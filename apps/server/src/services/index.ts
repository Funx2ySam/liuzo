import type { FastifyBaseLogger } from 'fastify'
import type { Config } from '../config.js'
import type { Database } from '../db/index.js'
import { createQueue } from '../core.js'
import { MockEmbyClient, type EmbyClient } from './emby.js'
import { RealEmbyClient } from './real-emby.js'
import { RealTmdbClient, MockTmdbClient } from './tmdb.js'
import { TelegramNotifier } from './telegram.js'
import { Snapshot } from './snapshot.js'
import { Requests } from './requests.js'

export async function services(cfg: Config, db: Database, log: FastifyBaseLogger) {
  const emby: EmbyClient = cfg.mock ? new MockEmbyClient(db) : new RealEmbyClient(cfg)
  const tmdb = cfg.mock ? new MockTmdbClient() : new RealTmdbClient(cfg)
  const cache = new Snapshot(db, emby, cfg.mock)
  await cache.load()
  const telegram = new TelegramNotifier(db, cfg, log)
  const requests = new Requests(db, cfg, tmdb, cache, telegram)
  return { cfg, db, emby, tmdb, cache, telegram, requests, write: createQueue() }
}
export type Services = Awaited<ReturnType<typeof services>>
