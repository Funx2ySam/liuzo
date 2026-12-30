import { and, eq, inArray, lte, sql } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { users, watchLogs, mediaRequests, sessions } from '../db/schema.js'
import type { Services } from '../services/index.js'
import { dateKey } from '../core.js'
import { films } from '../services/fixtures.js'

export function jobs({ cfg, db, cache, requests, emby, write }: Services) {
  async function poll() {
    const { value, embyStatus } = await cache.read('sessions')
    if (!embyStatus.connected) return
    for (const s of value) {
      if (s.paused) continue
      const u = await db.query.users.findFirst({ where: eq(users.embyUserId, s.embyUserId) })
      if (!u) continue
      const now = Date.now(),
        day = dateKey(now)
      const id = JSON.stringify([day, s.id, s.embyItemId, u.id])
      await db.update(users).set({ lastWatchedAt: now }).where(eq(users.id, u.id))
      await db
        .insert(watchLogs)
        .values({
          id,
          userId: u.id,
          embyItemId: s.embyItemId,
          tmdbId: s.tmdbId,
          mediaType: s.mediaType,
          title: s.title,
          posterUrl: cfg.mock
            ? films.find((f) => f.tmdbId === s.tmdbId)?.posterUrl
            : cfg.embyPublicUrl + '/Items/' + encodeURIComponent(s.embyItemId) + '/Images/Primary',
          durationSeconds: 60,
          completed: s.progress >= 90,
          watchedAt: now,
          dateKey: day,
        })
        .onConflictDoUpdate({
          target: watchLogs.id,
          set: {
            durationSeconds: sql`${watchLogs.durationSeconds}+60`,
            watchedAt: now,
            ...(s.progress >= 90 ? { completed: true } : {}),
          },
        })
    }
  }
  async function match() {
    const rows = await db.query.mediaRequests.findMany({
      where: inArray(mediaRequests.status, ['pending', 'finding']),
    })
    for (const row of rows) {
      const item = await emby.find(row)
      if (item)
        await write(async () => {
          const current = await db.query.mediaRequests.findFirst({ where: eq(mediaRequests.id, row.id) })
          if (
            current &&
            ['pending', 'finding'].includes(current.status) &&
            current.createdAt === row.createdAt
          )
            await requests.transition(row.id, { action: 'mark_fulfilled' }, item.embyItemId)
        })
    }
  }
  async function expire() {
    await db.delete(sessions).where(lte(sessions.expiresAt, Date.now()))
    const rows = await db.query.users.findMany({
      where: and(lte(users.expiresAt, Date.now()), eq(users.isDisabled, false)),
    })
    for (const row of rows)
      await write(async () => {
        const u = await db.query.users.findFirst({ where: eq(users.id, row.id) })
        if (!u || u.isDisabled || u.expiresAt === null || u.expiresAt > Date.now()) return
        await emby.policy(u.embyUserId, {
          allowedLibraries: u.allowedLibrariesJson,
          maxStreams: u.maxStreams,
          isDisabled: true,
        })
        await db.update(users).set({ isDisabled: true, updatedAt: Date.now() }).where(eq(users.id, u.id))
        await db.delete(sessions).where(eq(sessions.userId, u.id))
      })
  }
  return { poll, match, expire }
}
export function schedule(app: FastifyInstance, work: ReturnType<typeof jobs>) {
  const timers: NodeJS.Timeout[] = []
  const running = new Set<Promise<void>>()
  function every(minutes: number, fn: () => Promise<void>) {
    let active = false
    timers.push(
      setInterval(() => {
        if (active) return
        active = true
        const task = fn()
          .catch((err) => app.log.error({ err }, 'Background job failed'))
          .finally(() => {
            active = false
            running.delete(task)
          })
        running.add(task)
      }, minutes * 60000).unref(),
    )
  }
  app.addHook('onReady', async () => {
    every(1, work.poll)
    every(5, work.match)
    every(15, work.expire)
  })
  app.addHook('onClose', async () => {
    timers.forEach(clearInterval)
    await Promise.allSettled(running)
  })
}
