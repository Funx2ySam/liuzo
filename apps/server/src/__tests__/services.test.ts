import { it, afterEach, expect, vi, inject } from 'vitest'
import { join } from 'node:path'
import { buildApp } from '../app.js'
import { config } from '../config.js'
import { RealEmbyClient } from '../services/real-emby.js'
import { RealTmdbClient } from '../services/tmdb.js'
import { users, watchLogs } from '../db/schema.js'
import { dateKey } from '../core.js'
import { stats } from '../services/stats.js'

afterEach(() => {
  vi.unstubAllGlobals()
})
const cfg = config({
  EMBY_URL: 'https://emby.test',
  EMBY_API_KEY: 'api',
  TMDB_API_KEY: 'test',
  TELEGRAM_BOT_TOKEN: 'token',
  TELEGRAM_CHAT_ID: 'room',
})
it('retains the last real overview across restart when Emby goes offline', async () => {
  const options = { ...cfg, databasePath: join(inject('tempRoot'), 'offline.db') }
  const mock = vi.fn(async (url: string) => {
    switch (new URL(url).pathname) {
      case '/Users/AuthenticateByName':
        return Response.json({
          User: { Id: 'admin-id', Name: 'root', Policy: { IsAdministrator: true } },
        })
      case '/Items/Counts':
        return Response.json({ MovieCount: 321, SeriesCount: 23 })
      case '/Sessions':
        return Response.json([])
      case '/user_usage_stats/SubmitCustomQuery':
        return Response.json({ results: [[new Date().toISOString(), 'u', '1', 'played', 3600]] })
      default:
        return new Response(null, { status: 404 })
    }
  })
  vi.stubGlobal('fetch', mock)
  let app = await buildApp(options)
  try {
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/admin/login',
      payload: { username: 'root', password: 'test' },
    })
    expect(login.statusCode).toBe(200)
    const headers = { cookie: 'liuzo_session=' + login.cookies[0].value }
    const overview = async () => (await app.inject({ url: '/api/admin/overview', headers })).json()
    const first = await overview()
    expect(first.metrics).toMatchObject({ movieCount: 321, hours7d: 1 })
    expect(
      (await app.inject({ method: 'POST', url: '/api/admin/emby/mock-offline', headers })).statusCode,
    ).toBe(404)
    await app.close()
    mock.mockRejectedValue(Error('offline'))
    app = await buildApp(options)
    const cached = await overview()
    expect(cached.embyStatus.connected).toBe(false)
    expect(cached.metrics).toEqual(first.metrics)
    expect(cached.hot7d).toEqual(first.hot7d)
  } finally {
    await app.close()
  }
})
it('selects mock mode for incomplete Emby configuration', () => {
  expect(config({ EMBY_URL: 'https://emby.test' }).mock).toBe(true)
  expect(config({ EMBY_API_KEY: 'key' }).mock).toBe(true)
  expect(cfg.mock).toBe(false)
})
it('maps Emby users and policies, session ticks and task history and dispatches controls', async () => {
  const calls: { path: string; method: string; body: unknown }[] = []
  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    const path = new URL(url).pathname
    calls.push({ path, method: options.method!, body: options.body && JSON.parse(String(options.body)) })
    const user = {
      Id: 'u',
      Name: 'friend',
      Policy: { IsAdministrator: true, EnabledFolders: ['1'], EnableAudioPlaybackTranscoding: true },
    }
    switch (path) {
      case '/Users/AuthenticateByName':
        return Response.json({ User: user })
      case '/Users/New':
      case '/Users/u':
        return Response.json(user)
      case '/Library/VirtualFolders':
        return Response.json([{ ItemId: '1', Name: '电影' }])
      case '/Sessions':
        return Response.json([
          {},
          {
            Id: 's',
            UserId: 'u',
            DeviceName: 'TV',
            NowPlayingItem: { Id: 'm', Type: 'Movie', Name: 'film', RunTimeTicks: 36e9 },
            PlayState: { PositionTicks: 9e9, PlayMethod: 'Transcode' },
          },
        ])
      case '/ScheduledTasks':
        return Response.json([
          {
            Id: 'a',
            Name: 'Scan',
            Category: 'Library',
            State: 'Running',
            CurrentProgressPercentage: 40,
            LastExecutionResult: {
              StartTimeUtc: '2026-01-01T10:00:00Z',
              EndTimeUtc: '2026-01-01T10:01:00Z',
              Status: 'Failed',
              ErrorMessage: 'issue',
            },
          },
        ])
      default:
        return new Response(null, { status: 204 })
    }
  })
  const client = new RealEmbyClient(cfg)
  expect((await client.authenticate('friend', 'password'))?.isAdmin).toBe(true)
  await client.createUser('friend', 'password', {
    allowedLibraries: ['电影'],
    isDisabled: false,
    maxStreams: 2,
  })
  expect(calls).toContainEqual({
    path: '/Users/u/Policy',
    method: 'POST',
    body: expect.objectContaining({
      EnabledFolders: ['1'],
      SimultaneousStreamLimit: 2,
      EnableAudioPlaybackTranscoding: true,
    }),
  })
  expect(await client.sessions()).toMatchObject([
    { progress: 25, remainingMinutes: 45, isTranscoding: true },
  ])
  expect(await client.tasks()).toMatchObject([
    { category: '媒体库', durationSeconds: 60, error: 'issue', progress: 40 },
  ])
  await client.control('a', true)
  await client.control('a', false)
  expect(calls.slice(-2).map((c) => c.method)).toEqual(['POST', 'DELETE'])
})
it('filters TMDB search, maps seasons and matches Emby by provider or title and year', async () => {
  const tv = {
    id: 10,
    name: '夜航灯',
    media_type: 'tv',
    first_air_date: '2026-01-01',
    number_of_seasons: 2,
    poster_path: '/cover.jpg',
  }
  const tmdb = new RealTmdbClient(cfg),
    emby = new RealEmbyClient(cfg)
  const mock = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ results: [tv, { media_type: 'person' }] }))
    .mockResolvedValueOnce(Response.json(tv))
    .mockResolvedValueOnce(
      Response.json({
        Items: [{ Id: 'one', Type: 'Series', Name: 'other', ProviderIds: { Tmdb: '10' } }],
      }),
    )
    .mockResolvedValueOnce(Response.json({ Items: [] }))
    .mockResolvedValueOnce(
      Response.json({ Items: [{ Id: 'two', Type: 'Series', Name: '夜航灯', ProductionYear: 2026 }] }),
    )
  vi.stubGlobal('fetch', mock)
  expect(await tmdb.search('夜航')).toHaveLength(1)
  expect(mock.mock.calls[0][0]).toContain('language=zh-CN')
  const details = await tmdb.detail('tv', 10)
  expect(details).toMatchObject({
    totalSeasons: 2,
    year: 2026,
    posterUrl: cfg.imageUrl + '/w500/cover.jpg',
  })
  expect((await emby.find(details))?.embyItemId).toBe('one')
  expect((await emby.find(details))?.embyItemId).toBe('two')
})
it('prefers reporting data and falls back when unavailable or disabled', async () => {
  const app = await buildApp({ ...cfg, databasePath: join(inject('tempRoot'), 'plugin.db') })
  try {
    const { db, emby } = app.services
    const [user] = await db
      .insert(users)
      .values({ username: 'A', displayName: 'A', embyUserId: 'u' })
      .returning()
    const now = Date.now()
    await db
      .insert(watchLogs)
      .values({
        userId: user.id,
        embyItemId: 'id',
        title: 'local',
        durationSeconds: 3600,
        mediaType: 'movie',
        watchedAt: now,
        dateKey: dateKey(now),
      })
    const mock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ results: [[new Date(now).toISOString(), 'u', 'm', 'plugin', 7200]] }),
      )
      .mockResolvedValueOnce(Response.json({ Items: [{ Id: 'm', RunTimeTicks: 7200e7 }] }))
      .mockImplementation(async () => new Response(null, { status: 404 }))
    vi.stubGlobal('fetch', mock)
    const result = await stats(db, emby, user)
    expect(result.profile.stats.hours30d).toBe(2)
    expect(result.profile.stats.completedCount30d).toBe(1)
    expect(result.hot7d[0].title).toBe('plugin')
    expect(result.friends7d[0].hours).toBe(2)
    expect(result.dailyHours30d.at(-1)?.hours).toBe(2)
    expect((await stats(db, emby, user)).hours7d).toBe(1)
    mock.mockClear()
    expect((await stats(db, new RealEmbyClient({ ...cfg, reporting: false }), user)).hours7d).toBe(1)
    expect(mock).not.toHaveBeenCalled()
  } finally {
    await app.close()
  }
})
it('records successful and failed Telegram responses without sending external messages', async () => {
  const app = await buildApp({ ...cfg, mock: true, databasePath: join(inject('tempRoot'), 'notify.db') })
  try {
    const mock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockRejectedValueOnce(Error('offline'))
    vi.stubGlobal('fetch', mock)
    const { requests, db, telegram } = app.services
    const card = (await requests.board()).pending[0]
    await requests.transition(card.id, { action: 'mark_fulfilled' }, '42')
    expect(mock.mock.calls[0][0]).toContain('/bottoken/sendMessage')
    expect(JSON.parse(mock.mock.calls[0][1].body).text).toContain('id=42')
    expect((await telegram.send('request_created')).status).toBe('failed')
    const logs = await db.query.notificationLogs.findMany()
    expect(logs.map((l) => l.status)).toEqual(['sent', 'failed'])
  } finally {
    await app.close()
  }
})
