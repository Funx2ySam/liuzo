import { buildApp } from './app.js'
import { config } from './config.js'
const cfg = config()
const app = await buildApp(cfg, { jobs: true, logger: true })
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void app.close())
try {
  await app.listen({ host: cfg.mock ? '127.0.0.1' : '0.0.0.0', port: cfg.port })
} catch (e) {
  await app.close()
  throw e
}
