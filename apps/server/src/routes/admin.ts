import { randomInt } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { policySchema, transitionSchema, type Overview } from '@liuzo/shared'
import { DAY, publicUser, missing, conflict, invalid } from '../core.js'
import { users, invites, passwordResetTokens as resets, mediaRequests, sessions } from '../db/schema.js'
import { MockEmbyClient } from '../services/emby.js'
import type { Services } from '../services/index.js'
import { idParams, codeParams, expireInvites, token } from './auth.js'

function inviteCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'
  const part = () => Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join('')
  return part() + '-' + part()
}
export function adminRoutes(app: FastifyInstance, s: Services) {
  const { cfg, db, emby, cache, requests, write, telegram } = s
  let initialized = false
  app.get('/overview', async (): Promise<Overview> => {
    const [counts, live] = await Promise.all([cache.read('counts'), cache.read('sessions')])
    const connected = live.embyStatus.connected && counts.embyStatus.connected
    // Keep these pages usable even when the first visit happens during an outage.
    if (connected && !initialized) {
      const initial = await Promise.all([cache.read('tasks'), cache.read('libraries')])
      initialized = initial.every((result) => result.embyStatus.connected)
    }
    const { dailyHours30d, hours7d, hot7d, friends7d } = await cache.summary(connected)
    const pendingRequests = await db.$count(mediaRequests, eq(mediaRequests.status, 'pending'))
    const [lead, ...others] = connected ? live.value : []
    return {
      embyStatus: cache.status(connected),
      metrics: { ...counts.value, hours7d, pendingRequests },
      nowPlaying: { lead: lead ?? null, others },
      dailyHours30d,
      hot7d,
      friends7d,
    }
  })
  app.post('/emby/reconnect', async () => {
    if (emby instanceof MockEmbyClient) emby.offline = false
    return { embyStatus: (await cache.read('counts')).embyStatus }
  })
  if (emby instanceof MockEmbyClient)
    app.post('/emby/mock-offline', async (req) => {
      const { offline } = z.strictObject({ offline: z.boolean().optional() }).parse(req.body ?? {})
      emby.offline = offline ?? !emby.offline
      return { embyStatus: (await cache.read('counts')).embyStatus }
    })
  app.get('/requests', async () => requests.board())
  app.patch('/requests/:id', async (req) =>
    write(() => requests.transition(idParams.parse(req.params).id, transitionSchema.parse(req.body))),
  )
  app.get('/users', async () => {
    await expireInvites(s)
    const [libs, live] = await Promise.all([cache.read('libraries'), cache.read('sessions')])
    const availableLibraries = libs.value
    const connected = live.embyStatus.connected && libs.embyStatus.connected
    const { friends7d } = await cache.summary(connected)
    const watching = new Set(
      live.embyStatus.connected ? live.value.filter((p) => !p.paused).map((p) => p.embyUserId) : [],
    )
    const list = await db.query.users.findMany({ where: eq(users.isAdmin, false) })
    return {
      users: list.map((u) => {
        const friend = friends7d.find((f) => f.userId === u.id)
        return {
          ...publicUser(u),
          lastWatchedAt: friend?.lastWatchedAt ?? u.lastWatchedAt,
          hours7d: friend?.hours ?? 0,
          isWatching: watching.has(u.embyUserId),
        }
      }),
      invites: await db.query.invites.findMany({ orderBy: desc(invites.createdAt) }),
      availableLibraries,
      embyStatus: cache.status(connected),
    }
  })
  app.post('/invites', async ({ account }) => {
    const [invite] = await db
      .insert(invites)
      .values({ code: inviteCode(), createdByUserId: account.id, expiresAt: Date.now() + 7 * DAY })
      .returning()
    return { ...invite, inviteUrl: cfg.appUrl + '/join/' + invite.code }
  })
  app.delete('/invites/:code', async (req) =>
    write(async () => {
      const { code } = codeParams.parse(req.params)
      await expireInvites(s)
      const [row] = await db
        .update(invites)
        .set({ status: 'revoked' })
        .where(and(eq(invites.code, code), eq(invites.status, 'active')))
        .returning()
      return row ?? conflict()
    }),
  )
  async function target(req: FastifyRequest) {
    const { id } = idParams.parse(req.params)
    return (
      (await db.query.users.findFirst({ where: and(eq(users.id, id), eq(users.isAdmin, false)) })) ??
      missing()
    )
  }
  app.patch('/users/:id', async (req) =>
    write(async () => {
      const u = await target(req)
      const p = policySchema.parse(req.body)
      const allowedLibraries = p.allowedLibraries ?? u.allowedLibrariesJson,
        maxStreams = p.maxStreams ?? u.maxStreams,
        isDisabled = p.isDisabled ?? u.isDisabled
      if (p.allowedLibraries) {
        const available = await emby.libraries()
        if (allowedLibraries.some((x) => !available.includes(x) && !u.allowedLibrariesJson.includes(x)))
          invalid()
      }
      const e = p.expireOption
      const expiresAt = !e
        ? u.expiresAt
        : e === 'forever'
          ? null
          : Date.now() + DAY * { '30d': 30, '90d': 90, '1y': 365 }[e]
      await emby.policy(u.embyUserId, { allowedLibraries, maxStreams, isDisabled })
      const [updated] = await db
        .update(users)
        .set({
          allowedLibrariesJson: allowedLibraries,
          maxStreams,
          isDisabled,
          expiresAt,
          updatedAt: Date.now(),
        })
        .where(eq(users.id, u.id))
        .returning()
      if (isDisabled) await db.delete(sessions).where(eq(sessions.userId, u.id))
      return publicUser(updated)
    }),
  )
  app.post('/users/:id/reset-password', async (req) =>
    write(async () => {
      const u = await target(req)
      const value = token(),
        expiresAt = Date.now() + DAY
      await db.transaction(async (tx) => {
        await tx
          .update(resets)
          .set({ usedAt: Date.now() })
          .where(and(eq(resets.userId, u.id), isNull(resets.usedAt)))
        await tx.insert(resets).values({ token: value, userId: u.id, expiresAt })
      })
      return { resetUrl: cfg.appUrl + '/reset/' + value, token: value, expiresAt }
    }),
  )
  async function tasks() {
    const { value, embyStatus } = await cache.read('tasks')
    return {
      embyStatus,
      groups: (['媒体库', '维护'] as const).map((category) => ({
        category,
        tasks: value.filter((t) => t.category === category),
      })),
    }
  }
  app.get('/tasks', tasks)
  for (const op of ['run', 'stop']) {
    app.post('/tasks/:id/' + op, async (req) => {
      await emby.control(idParams.parse(req.params).id, op === 'run')
      return tasks()
    })
  }
  app.post('/notifications/test', async () => telegram.send('request_created'))
}
