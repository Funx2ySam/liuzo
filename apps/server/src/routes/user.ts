import type { FastifyInstance } from 'fastify'
import { and, eq, isNull } from 'drizzle-orm'
import { changePasswordSchema, mediaParams, requestSchema, searchSchema } from '@liuzo/shared'
import type { Services } from '../services/index.js'
import { stats } from '../services/stats.js'
import { publicUser } from '../core.js'
import { passwordResetTokens as resets } from '../db/schema.js'
import { invalidCredentials } from './auth.js'

export function userRoutes(
  app: FastifyInstance,
  { cfg, db, emby, cache, tmdb, requests, write }: Services,
) {
  app.get('/home', async ({ account }) => {
    const { value } = await cache.read('latest')
    const recentAdded = await Promise.all(
      value.filter((m) => m.tmdbId > 0).map((m) => requests.detail(m, account.id, m.embyItemId)),
    )
    return {
      hero: recentAdded[0] ?? null,
      recentAdded,
      myRequests: await requests.list(account.id, true),
    }
  })
  app.get('/search', async ({ query, account }) => {
    const { q } = searchSchema.parse(query)
    if (!q) return requests.list(account.id, false)
    const found = await tmdb.search(q)
    return Promise.all(found.map((m) => requests.detail(m, account.id)))
  })
  app.get('/media/:mediaType/:tmdbId', async ({ params, account }) => {
    const { mediaType, tmdbId } = mediaParams.parse(params)
    return requests.detail(await tmdb.detail(mediaType, tmdbId), account.id)
  })
  app.post('/requests', async ({ body, account }) =>
    write(() => requests.vote(requestSchema.parse(body), account.id)),
  )
  app.delete('/requests/:mediaType/:tmdbId', async ({ params, account }) =>
    write(() => requests.withdraw(mediaParams.parse(params), account.id)),
  )
  app.get('/me', async ({ account }) => ({
    user: publicUser(account),
    ...(await stats(db, emby, account)).profile,
    embyPublicUrl: cfg.embyPublicUrl,
  }))
  app.post('/password', async ({ body, account }) =>
    write(async () => {
      const { currentPassword, newPassword } = changePasswordSchema.parse(body)
      const identity = await emby.authenticate(account.username, currentPassword)
      if (identity?.embyUserId !== account.embyUserId) throw invalidCredentials()
      await emby.password(account.embyUserId, newPassword, currentPassword)
      await db
        .update(resets)
        .set({ usedAt: Date.now() })
        .where(and(eq(resets.userId, account.id), isNull(resets.usedAt)))
      return { ok: true }
    }),
  )
}
