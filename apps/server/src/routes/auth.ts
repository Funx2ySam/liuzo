import { randomBytes, createHmac } from 'node:crypto'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { and, eq, gt, isNull, lte, sql } from 'drizzle-orm'
import { z } from 'zod'
import { loginSchema, registerSchema, resetSchema, type Role } from '@liuzo/shared'
import type { Services } from '../services/index.js'
import {
  users,
  sessions,
  loginAttempts,
  invites,
  passwordResetTokens as resets,
  type UserRow,
} from '../db/schema.js'
import { DAY, ApiError, denied, publicUser } from '../core.js'
import { disabled, taken } from '../services/emby.js'

declare module 'fastify' {
  interface FastifyRequest {
    account: UserRow
    scope: Role
  }
}
export const codeParams = z.object({ code: z.string().max(100).toUpperCase() })
export const idParams = z.object({ id: z.string().regex(/^[\w-]{1,128}$/) })
const tokenParams = z.object({ token: z.string().max(200) })
export const token = () => randomBytes(32).toString('base64url')
export const invalidCredentials = () => new ApiError(401, 'INVALID_CREDENTIALS', '账号或密码错误')
const locked = () => new ApiError(429, 'LOCKED', '连续输错 5 次，请 15 分钟后再试')
const invalidReset = () => new ApiError(400, 'INVALID_RESET_TOKEN', '链接已失效')
const cookie = 'liuzo_session'

export function authRoutes(app: FastifyInstance, { db, cfg, emby, write }: Services) {
  const digest = (s: string) =>
    createHmac('sha256', cfg.secret)
      .update(cfg.mock ? 'mock' : cfg.embyUrl)
      .update(s)
      .digest('hex')
  const authUser = (user: UserRow, role: Role) => ({
    ...publicUser(user),
    role,
    embyPublicUrl: cfg.embyPublicUrl,
  })
  const options = {
    path: '/',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: cfg.appUrl.startsWith('https:'),
  }
  async function login(reply: FastifyReply, u: UserRow, scope: Role) {
    const raw = token(),
      ttl = 7 * DAY
    await db
      .insert(sessions)
      .values({ id: digest(raw), scope, userId: u.id, expiresAt: Date.now() + ttl })
    reply.setCookie(cookie, raw, { ...options, maxAge: ttl / 1000 })
    return authUser(u, scope)
  }
  function guard(scope?: Role) {
    return async (req: FastifyRequest) => {
      const id = req.cookies[cookie]
      const session =
        id &&
        (await db.query.sessions.findFirst({
          where: and(eq(sessions.id, digest(id)), gt(sessions.expiresAt, Date.now())),
        }))
      const u = session && (await db.query.users.findFirst({ where: eq(users.id, session.userId) }))
      if (!session || !u) throw new ApiError(401, 'UNAUTHORIZED', '请登录')
      if (denied(u)) throw disabled()
      if ((scope && session.scope !== scope) || (session.scope === 'admin' && !u.isAdmin))
        throw new ApiError(403, 'FORBIDDEN', '没有访问权限')
      req.account = u
      req.scope = session.scope
    }
  }
  app.get('/api/auth/me', { preHandler: guard() }, async (req) => authUser(req.account, req.scope))
  for (const scope of ['user', 'admin'] as const) {
    app.post(scope === 'admin' ? '/api/auth/admin/login' : '/api/auth/login', async (req, reply) => {
      const { username, password } = loginSchema.parse(req.body)
      return write(async () => {
        const name = username.toLowerCase()
        const key = scope + ':' + (cfg.mock && name === 'xiaolin' ? '小林' : name)
        const where = eq(loginAttempts.key, key)
        const old = await db.query.loginAttempts.findFirst({ where })
        if (old?.lockedUntil && old.lockedUntil > Date.now()) throw locked()
        const identity = await emby.authenticate(username, password)
        if (!identity) {
          const failCount = 1 + (old?.lockedUntil ? 0 : (old?.failCount ?? 0))
          const update = {
            failCount,
            lockedUntil: failCount >= 5 ? Date.now() + 900000 : null,
            updatedAt: Date.now(),
          }
          await db
            .insert(loginAttempts)
            .values({ key, ...update })
            .onConflictDoUpdate({ target: loginAttempts.key, set: update })
          throw failCount >= 5 ? locked() : invalidCredentials()
        }
        await db.delete(loginAttempts).where(where)
        if (scope === 'admin' && !identity.isAdmin)
          throw new ApiError(403, 'NOT_ADMIN', '需要管理员账号')
        const { policy, ...account } = identity
        const settings = policy
          ? { allowedLibrariesJson: policy.allowedLibraries, maxStreams: policy.maxStreams }
          : {}
        const [user] = await db
          .insert(users)
          .values({ ...account, ...settings, displayName: account.username })
          .onConflictDoUpdate({
            target: users.embyUserId,
            set: {
              username: account.username,
              isAdmin: account.isAdmin,
              ...settings,
              updatedAt: Date.now(),
            },
          })
          .returning()
        if (denied(user)) throw disabled()
        return login(reply, user, scope)
      })
    })
  }
  app.post('/api/auth/logout', async (req, reply) => {
    const raw = req.cookies[cookie]
    if (raw) await db.delete(sessions).where(eq(sessions.id, digest(raw)))
    reply.clearCookie(cookie, options)
    return { ok: true }
  })
  async function validate(code: string) {
    const row = await db.query.invites.findFirst({ where: eq(invites.code, code) })
    if (!row) return { status: 'not_found' }
    if (row.status !== 'active') return { status: row.status }
    if (row.expiresAt <= Date.now()) return { status: 'expired' }
    return { status: 'valid', code, expiresAt: row.expiresAt }
  }
  app.get('/api/invites/:code', async (req) => validate(codeParams.parse(req.params).code))
  app.post('/api/invites/:code/register', async (req, reply) => {
    const { code } = codeParams.parse(req.params),
      { username, password } = registerSchema.parse(req.body)
    return write(async () => {
      if ((await validate(code)).status !== 'valid')
        throw new ApiError(400, 'INVALID_INVITE', '邀请码无效')
      if (
        await db.query.users.findFirst({
          where: eq(sql`lower(${users.username})`, username.toLowerCase()),
        })
      )
        throw taken()
      const allowedLibraries = await emby.libraries()
      const identity = await emby.createUser(username, password, {
        maxStreams: 2,
        allowedLibraries,
        isDisabled: false,
      })
      const u = await db.transaction(async (tx) => {
        const [user] = await tx
          .insert(users)
          .values({
            username,
            displayName: username,
            embyUserId: identity.embyUserId,
            mockPasswordHash: identity.mockPasswordHash,
            allowedLibrariesJson: allowedLibraries,
            invitedByCode: code,
          })
          .returning()
        await tx
          .update(invites)
          .set({ status: 'used', usedAt: Date.now(), usedByUserId: user.id, usedByName: username })
          .where(eq(invites.code, code))
        return user
      })
      return {
        user: await login(reply, u, 'user'),
        embyPublicUrl: cfg.embyPublicUrl,
        downloadUrl: 'https://emby.media/download.html',
      }
    })
  })
  async function resetData(req: FastifyRequest) {
    const { token } = tokenParams.parse(req.params)
    const row = await db.query.passwordResetTokens.findFirst({
      where: and(eq(resets.token, token), isNull(resets.usedAt), gt(resets.expiresAt, Date.now())),
    })
    if (!row) throw invalidReset()
    const user = await db.query.users.findFirst({ where: eq(users.id, row.userId) })
    if (!user) throw invalidReset()
    return user
  }
  app.get('/api/auth/reset/:token', async (req) => ({
    valid: true,
    username: (await resetData(req)).username,
  }))
  app.post('/api/auth/reset/:token', async (req) =>
    write(async () => {
      const { password } = resetSchema.parse(req.body)
      const u = await resetData(req)
      await emby.password(u.embyUserId, password)
      await db.transaction(async (tx) => {
        await tx
          .update(resets)
          .set({ usedAt: Date.now() })
          .where(and(eq(resets.userId, u.id), isNull(resets.usedAt)))
        await tx.delete(sessions).where(eq(sessions.userId, u.id))
      })
      return { ok: true }
    }),
  )
  return guard
}
export async function expireInvites({ db }: Services) {
  await db
    .update(invites)
    .set({ status: 'expired' })
    .where(and(eq(invites.status, 'active'), lte(invites.expiresAt, Date.now())))
}
