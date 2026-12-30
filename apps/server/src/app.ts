import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import cors from '@fastify/cors'
import fastifyStatic from '@fastify/static'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { z, ZodError } from 'zod'
import { config, type Config } from './config.js'
import { openDatabase } from './db/index.js'
import { seedMockData } from './db/seed.js'
import { ApiError } from './core.js'
import { services } from './services/index.js'
import { authRoutes } from './routes/auth.js'
import { userRoutes } from './routes/user.js'
import { adminRoutes } from './routes/admin.js'
import { poster } from './routes/posters.js'
import { jobs, schedule } from './jobs/index.js'

declare module 'fastify' {
  interface FastifyInstance {
    services: Awaited<ReturnType<typeof services>>
    jobs: ReturnType<typeof jobs>
  }
}

export async function buildApp(cfg: Config = config(), options = { jobs: false, logger: false }) {
  const app = Fastify({
    logger: options.logger
      ? { serializers: { req: (req) => ({ method: req.method, route: req.routeOptions?.url }) } }
      : false,
  })
  const db = await openDatabase(cfg.databasePath)
  app.addHook('onClose', async () => db.$client.close())
  try {
    if (cfg.mock) await seedMockData(db)
    const s = await services(cfg, db, app.log)
    const work = jobs(s)
    app.decorate('services', s)
    app.decorate('jobs', work)
    if (options.jobs) schedule(app, work)
    await app.register(cookie)
    await app.register(cors, {
      origin: cfg.appUrl,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    })
    app.setErrorHandler((error, req, reply) => {
      if (error instanceof ApiError)
        return reply.code(error.status).send({ error: { code: error.code, message: error.message } })
      if (
        error instanceof ZodError ||
        (error instanceof Error && 'statusCode' in error && Number(error.statusCode) < 500)
      )
        return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: '参数无效' } })
      req.log.error({ err: error }, 'Unhandled failure')
      return reply.code(500).send({ error: { code: 'INTERNAL_ERROR', message: '服务器错误' } })
    })
    app.decorateRequest('account')
    app.decorateRequest('scope')
    const guard = authRoutes(app, s)
    app.register(
      async (router) => {
        router.addHook('preHandler', guard('user'))
        userRoutes(router, s)
      },
      { prefix: '/api/user' },
    )
    app.register(
      async (router) => {
        router.addHook('preHandler', guard('admin'))
        adminRoutes(router, s)
      },
      { prefix: '/api/admin' },
    )
    if (cfg.mock)
      app.get('/api/mock-posters/:id.svg', async (req, reply) => {
        const { id } = z.object({ id: z.coerce.number().int().positive() }).parse(req.params)
        return reply
          .type('image/svg+xml')
          .header('Cache-Control', 'public, max-age=86400')
          .send(poster(id))
      })
    const spa = existsSync(join(cfg.webDir, 'index.html'))
    if (spa) await app.register(fastifyStatic, { root: cfg.webDir })
    app.setNotFoundHandler((req, reply) => {
      if (spa && req.method === 'GET' && !/^\/api(?:\/|$|\?)/.test(req.url))
        return reply.sendFile('index.html')
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: '未找到该接口' } })
    })
    await app.ready()
    return app
  } catch (e) {
    await app.close()
    throw e
  }
}
