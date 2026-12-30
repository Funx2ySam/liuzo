import { mkdtemp, writeFile } from 'node:fs/promises'
import { inject } from 'vitest'
import { join } from 'node:path'
import { afterEach, beforeEach, it, expect, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { buildApp } from '../app.js'
import { config } from '../config.js'
import { users, loginAttempts, watchLogs, passwordResetTokens } from '../db/schema.js'
import { films } from '../services/fixtures.js'
import { MockEmbyClient } from '../services/emby.js'
import { DAY } from '../core.js'

let app: Awaited<ReturnType<typeof buildApp>>
let dir: string
function settings() {
  return config({ DATABASE_PATH: join(dir, 'test.db'), SESSION_SECRET: 'test', LIUZO_MOCK_MODE: 'true' })
}
beforeEach(async () => {
  dir = await mkdtemp(join(inject('tempRoot'), 'api-'))
  app = await buildApp(settings())
})
afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  await app.close()
})
function api(cookie = '') {
  return (method: 'POST' | 'GET' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url: '/api' + url, headers: { cookie }, payload })
}
const direct = api()
function login(name = '小林', password = 'liuzo-demo', admin = false) {
  return direct('POST', admin ? '/auth/admin/login' : '/auth/login', { username: name, password })
}
async function client(name = '小林', password = 'liuzo-demo') {
  const result = await login(name, password, name === 'admin')
  expect(result.statusCode, result.body).toBe(200)
  expect(result.headers['set-cookie']).toMatch(/HttpOnly/)
  return api(result.cookies[0].name + '=' + result.cookies[0].value)
}
it('distinguishes user and admin scopes, rejects non-admins and logs out', async () => {
  expect((await direct('GET', '/user/home')).statusCode).toBe(401)
  expect((await login('小林', 'liuzo-demo', true)).json().error.code).toBe('NOT_ADMIN')
  const user = await client('xiaolin'),
    admin = await client('admin')
  expect((await user('GET', '/auth/me')).json()).toMatchObject({ username: '小林', role: 'user' })
  expect((await admin('GET', '/auth/me')).json().role).toBe('admin')
  expect((await user('GET', '/admin/users')).statusCode).toBe(403)
  expect((await admin('GET', '/user/home')).statusCode).toBe(403)
  await user('POST', '/auth/logout')
  expect((await user('GET', '/auth/me')).statusCode).toBe(401)
})
it('clears failures on success and locks five simultaneous failures for 15 minutes', async () => {
  expect((await login('小林', 'bad')).json().error.code).toBe('INVALID_CREDENTIALS')
  await client()
  const results = await Promise.all(Array.from({ length: 5 }, () => login('小林', 'bad')))
  expect(results.filter((r) => r.statusCode === 401)).toHaveLength(4)
  expect((await login('xiaolin')).json().error.code).toBe('LOCKED')
  const db = app.services.db
  const attempt = await db.query.loginAttempts.findFirst()
  expect(attempt!.lockedUntil! - Date.now()).toBeGreaterThan(890000)
  await db.update(loginAttempts).set({ lockedUntil: Date.now() - 1 })
  await client()
  expect(await db.$count(loginAttempts)).toBe(0)
})
it('validates all invite states and prevents concurrent reuse', async () => {
  for (const [code, status] of Object.entries({
    '7K4Q-M2XD': 'valid',
    'P9WE-3HTN': 'used',
    'V5RB-8CJA': 'expired',
    unknown: 'not_found',
  })) {
    expect((await direct('GET', '/invites/' + code)).json().status).toBe(status)
  }
  const register = (username: string, password = 'sample123') =>
    direct('POST', '/invites/7K4Q-M2XD/register', { username, password })
  expect((await register('AA', 'no')).statusCode).toBe(400)
  expect((await register('admin')).statusCode).toBe(409)
  const both = await Promise.all([register('AAA'), register('BBB')])
  expect(both.map((r) => r.statusCode).sort()).toEqual([200, 400])
  const ok = both.find((r) => r.statusCode === 200)!
  expect(ok.json().downloadUrl).toContain('emby')
  expect((await api('liuzo_session=' + ok.cookies[0].value)('GET', '/auth/me')).json().username).toBe(
    ok.json().user.username,
  )
  expect((await direct('GET', '/invites/7K4Q-M2XD')).json().status).toBe('used')
  await client(ok.json().user.username, 'sample123')
})
it('exposes the prototype home, profile, catalog and ten local posters', async () => {
  const user = await client()
  const home = (await user('GET', '/user/home')).json()
  expect(home.hero.title).toBe('慢船')
  expect(home.myRequests).toHaveLength(3)
  expect(home.recentAdded).toHaveLength(4)
  expect((await user('GET', '/user/me')).json().stats).toEqual({ hours30d: 28.5, completedCount30d: 9 })
  expect((await user('GET', '/user/search?q=')).json()).toHaveLength(4)
  expect((await user('GET', '/user/search?q=' + encodeURIComponent('夜航'))).json()[0].tmdbId).toBe(10)
  const states = new Set()
  for (const f of films) {
    const item = (await user('GET', '/user/media/' + f.mediaType + '/' + f.tmdbId)).json()
    states.add(item.status)
    const img = await app.inject(item.posterUrl)
    expect(img.statusCode).toBe(200)
    expect(img.headers['content-type']).toContain('image/svg+xml')
    expect(img.body).toContain(f.title)
  }
  expect(states).toEqual(new Set(['pending', 'in', 'none', 'missing', 'finding']))
})
it('unions selected TV seasons and correctly withdraws each vote', async () => {
  const first = await client(),
    second = await client('Nina')
  const vote = { tmdbId: 10, mediaType: 'tv', seasons: [2] }
  expect((await first('POST', '/user/requests', { ...vote, seasons: [3] })).statusCode).toBe(400)
  for (let i = 0; i < 2; i++)
    expect((await first('POST', '/user/requests', vote)).json()).toMatchObject({
      voteCount: 1,
      mySeasons: [2],
      status: 'pending',
    })
  expect((await second('POST', '/user/requests', { ...vote, seasons: [1] })).json()).toMatchObject({
    voteCount: 2,
    requestedSeasons: [1, 2],
  })
  expect((await first('DELETE', '/user/requests/tv/10')).json()).toMatchObject({
    voteCount: 1,
    requestedSeasons: [1],
    hasVoted: false,
  })
  expect((await second('DELETE', '/user/requests/tv/10')).json().status).toBe('none')
  expect((await first('POST', '/user/requests', { mediaType: 'movie', tmdbId: 1 })).statusCode).toBe(409)
})
it('changes passwords, persists across restarts and invalidates sessions and reset links', async () => {
  const user = await client()
  const change = (currentPassword: string) =>
    user('POST', '/user/password', { currentPassword, newPassword: 'changed1' })
  expect((await change('wrong')).statusCode).toBe(401)
  expect((await change('liuzo-demo')).statusCode).toBe(200)
  await app.close()
  app = await buildApp(settings())
  expect((await login()).statusCode).toBe(401)
  const next = await client('小林', 'changed1')
  const id = (await next('GET', '/auth/me')).json().id
  const admin = await client('admin')
  const issue = async () => (await admin('POST', '/admin/users/' + id + '/reset-password')).json()
  const expired = await issue()
  await app.services.db.update(passwordResetTokens).set({ expiresAt: Date.now() - 1 })
  expect((await direct('GET', '/auth/reset/' + expired.token)).statusCode).toBe(400)
  const link = await issue()
  expect(link.resetUrl).toContain('/reset/' + link.token)
  const path = '/auth/reset/' + link.token
  expect((await direct('GET', path)).json().username).toBe('小林')
  expect((await direct('POST', path, { password: 'short' })).statusCode).toBe(400)
  expect((await direct('POST', path, { password: 'changed2' })).statusCode).toBe(200)
  expect((await direct('POST', path, { password: 'changed3' })).statusCode).toBe(400)
  expect((await next('GET', '/auth/me')).statusCode).toBe(401)
  await client('小林', 'changed2')
})
it('combines episode samples with their catalog series while retaining watch time and views', async () => {
  const admin = await client('admin')
  const overview = async () => (await admin('GET', '/admin/overview')).json()
  const before = await overview()
  await app.jobs.poll()
  const after = await overview()
  expect(after.hot7d.map((item: { title: string }) => item.title)).toEqual([
    '慢船',
    '第七月台',
    '花房夏天',
    '山的另一侧',
  ])
  expect(after.hot7d[1].views).toBe(before.hot7d[1].views + 1)
  expect(after.hot7d[1].hours).toBeCloseTo(before.hot7d[1].hours + 1 / 60, 2)
  expect(after.nowPlaying.others[0].title).toBe('第七月台 第 4 集')
})
it('serves snapshot metrics, tasks and libraries offline and reconnects', async () => {
  const admin = await client('admin')
  const overview = async () => (await admin('GET', '/admin/overview')).json()
  const lastSync = async () => (await app.services.db.query.snapshots.findFirst())!.syncedAt
  const start = Date.now()
  const initial = await overview()
  expect(initial.embyStatus.lastSyncedAt).toBeGreaterThanOrEqual(start)
  expect(initial.embyStatus.lastSyncedAt).toBe(await lastSync())
  expect(initial.metrics).toEqual({
    movieCount: 1284,
    seriesCount: 216,
    hours7d: 46.5,
    pendingRequests: 3,
  })
  expect(initial.dailyHours30d).toHaveLength(30)
  expect(initial.hot7d[0]).toMatchObject({ title: '慢船', views: 6 })
  expect(initial.friends7d[0]).toMatchObject({ name: '阿泽', hours: 12.5 })
  expect(initial.nowPlaying.lead.progress).toBe(62)
  expect(initial.nowPlaying.others[0].isTranscoding).toBe(true)
  const tasks = (await admin('GET', '/admin/tasks')).json()
  await admin('GET', '/admin/users')
  const lastConnected = await lastSync()
  await admin('POST', '/admin/emby/mock-offline')
  const offline = await overview()
  expect(offline.embyStatus).toMatchObject({
    connected: false,
    source: 'snapshot',
    lastSyncedAt: lastConnected,
  })
  expect(await lastSync()).toBe(lastConnected)
  expect(offline.metrics).toEqual(initial.metrics)
  expect(offline.nowPlaying.lead).toBeNull()
  expect((await admin('GET', '/admin/tasks')).json().groups).toEqual(tasks.groups)
  expect((await admin('GET', '/admin/users')).json().availableLibraries).toHaveLength(4)
  expect((await admin('POST', '/admin/emby/reconnect')).json().embyStatus.connected).toBe(true)
  const restored = await overview()
  expect(restored.embyStatus.connected).toBe(true)
  expect(restored.embyStatus.lastSyncedAt).toBeGreaterThan(lastConnected)
  expect(restored.embyStatus.lastSyncedAt).toBe(await lastSync())
})
it('moves cards, retries unavailable films and audits each notification once', async () => {
  const admin = await client('admin'),
    user = await client()
  const board = async () => (await admin('GET', '/admin/requests')).json()
  const card = (await board()).pending[0]
  expect(card.requesters).toEqual(['小林'])
  const path = '/admin/requests/' + card.id
  expect((await admin('PATCH', path, { action: 'start_finding' })).json().status).toBe('finding')
  expect(
    (await admin('PATCH', path, { action: 'mark_unavailable', reason: '画质太差' })).json().status,
  ).toBe('unavailable')
  expect((await user('GET', '/user/media/movie/6')).json()).toMatchObject({
    status: 'missing',
    unavailableReason: '画质太差',
  })
  expect((await user('POST', '/user/requests', { tmdbId: 6, mediaType: 'movie' })).json()).toMatchObject(
    { status: 'pending', voteCount: 1, unavailableReason: null },
  )
  expect((await admin('PATCH', path, { action: 'mark_fulfilled' })).json().status).toBe('fulfilled')
  expect((await admin('PATCH', path, { action: 'mark_fulfilled' })).statusCode).toBe(409)
  expect((await board()).done).toHaveLength(3)
  expect((await admin('POST', '/admin/notifications/test')).json().status).toBe('skipped')
  const logs = await app.services.db.query.notificationLogs.findMany()
  expect(logs.map((l) => l.eventType)).toEqual([
    'request_unavailable',
    'request_created',
    'request_fulfilled',
    'request_created',
  ])
  expect(logs[2].message).toContain('小林')
})
it('creates and revokes invites and updates policies', async () => {
  const admin = await client('admin')
  const invite = (await admin('POST', '/admin/invites')).json()
  expect(invite.code).toMatch(
    /^[ABCDEFGHJKMNPQRSTVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTVWXYZ23456789]{4}$/,
  )
  expect((await admin('DELETE', '/admin/invites/' + invite.code)).json().status).toBe('revoked')
  expect((await direct('GET', '/invites/' + invite.code)).json().status).toBe('revoked')
  const people = (await admin('GET', '/admin/users')).json().users
  expect(people).toHaveLength(10)
  const path = '/admin/users/' + people.find((p: { username: string }) => p.username === '小林').id
  expect((await admin('PATCH', path, { maxStreams: 4 })).statusCode).toBe(400)
  const policy = { allowedLibraries: ['电影'], maxStreams: 3, isDisabled: true }
  const updated = (await admin('PATCH', path, { ...policy, expireOption: '30d' })).json()
  expect(updated).toMatchObject(policy)
  expect(updated.expiresAt).toBeGreaterThan(Date.now() + 29 * DAY)
  expect((await login()).json().error.code).toBe('ACCOUNT_DISABLED')
  await admin('PATCH', path, { isDisabled: false, expireOption: 'forever' })
  await client()
})
it('runs and stops scheduled tasks', async () => {
  const admin = await client('admin')
  const { groups } = (await admin('GET', '/admin/tasks')).json()
  expect(groups[0].tasks.length + groups[1].tasks.length).toBe(7)
  const path = '/admin/tasks/' + groups[0].tasks[0].id
  expect((await admin('POST', path + '/run')).json().groups[0].tasks[0].state).toBe('Running')
  expect((await admin('POST', path + '/stop')).json().groups[0].tasks[0].state).toBe('Idle')
})
it('samples sessions, fulfills once and disables expired accounts', async () => {
  const { db, emby } = app.services
  const before = await db.$count(watchLogs)
  await app.jobs.poll()
  await app.jobs.poll()
  expect(await db.$count(watchLogs)).toBe(before + 2)
  expect(await db.query.watchLogs.findMany({ where: eq(watchLogs.durationSeconds, 120) })).toHaveLength(
    2,
  )
  if (!(emby instanceof MockEmbyClient)) throw Error()
  emby.items.push({ ...films[5], embyItemId: 'new-film' })
  await app.jobs.match()
  await app.jobs.match()
  const logs = await db.query.notificationLogs.findMany()
  expect(logs).toHaveLength(1)
  expect(logs[0].message).toContain('new-film')
  await db
    .update(users)
    .set({ expiresAt: Date.now() - 1 })
    .where(eq(users.username, '小林'))
  await app.jobs.expire()
  expect((await db.query.users.findFirst({ where: eq(users.username, '小林') }))!.isDisabled).toBe(true)
})
it('serves an existing SPA while preserving API 404 JSON', async () => {
  await app.close()
  await writeFile(join(dir, 'index.html'), '<main>Liuzo</main>')
  app = await buildApp({ ...settings(), webDir: dir }, { jobs: true, logger: false })
  expect((await app.inject('/admin/tasks')).body).toBe('<main>Liuzo</main>')
  expect((await direct('GET', '/unknown')).json().error.code).toBe('NOT_FOUND')
})
it('provides artwork, playable history and live admin user stats', async () => {
  const user = await client(),
    admin = await client('admin')
  const profile = (await user('GET', '/user/me')).json()
  expect(profile.recentlyWatched[0]).toMatchObject({ tmdbId: 1, mediaType: 'movie' })
  const overview = (await admin('GET', '/admin/overview')).json()
  expect(overview.nowPlaying.lead.backdropUrl).toBe('/assets/hero-wide.svg')
  expect(overview.nowPlaying.others[0].posterUrl).toContain('2.svg')
  expect(overview.friends7d.at(-1).lastWatchedAt).toEqual(expect.any(Number))
  const list = (await admin('GET', '/admin/users')).json().users
  expect(list).toContainEqual(
    expect.objectContaining({ username: '阿泽', isWatching: true, hours7d: 12.5 }),
  )
})
