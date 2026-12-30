import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
const root = fileURLToPath(new URL('../../../', import.meta.url))
const envPath = resolve(root, '.env')
if (existsSync(envPath)) process.loadEnvFile(envPath)
export function config(env: NodeJS.ProcessEnv = process.env) {
  const url = (value: string) => value.replace(/\/+$/, '')
  const embyUrl = url(env.EMBY_URL || '')
  const embyKey = env.EMBY_API_KEY?.trim() || ''
  const mock = env.LIUZO_MOCK_MODE === 'true' || !embyUrl || !embyKey
  return {
    port: Number(env.PORT || 3001),
    mock,
    embyUrl,
    embyKey,
    embyPublicUrl: url(env.EMBY_PUBLIC_URL || embyUrl || 'https://emby.example.com'),
    appUrl: url(env.APP_PUBLIC_URL || 'http://localhost:5173'),
    secret: env.SESSION_SECRET || randomBytes(32).toString('hex'),
    databasePath: resolve(root, env.DATABASE_PATH || 'data/liuzo.db'),
    webDir: resolve(root, 'apps/web/dist'),
    reporting: env.EMBY_PLAYBACK_REPORTING_ENABLED !== 'false',
    tmdbKey: env.TMDB_API_KEY || '',
    tmdbUrl: url(env.TMDB_API_BASE_URL || 'https://api.themoviedb.org/3'),
    imageUrl: url(env.TMDB_IMAGE_BASE_URL || 'https://image.tmdb.org/t/p'),
    telegramToken: env.TELEGRAM_BOT_TOKEN || '',
    chatId: env.TELEGRAM_CHAT_ID || '',
    telegramUrl: url(env.TELEGRAM_API_BASE_URL || 'https://api.telegram.org'),
  }
}
export type Config = ReturnType<typeof config>
