import type { EmbyStatus, Media, Playing, Task } from '@liuzo/shared'
import type { Database } from '../db/index.js'
import { snapshots } from '../db/schema.js'
import { createQueue } from '../core.js'
import type { EmbyClient, Item } from './emby.js'
import { stats } from './stats.js'

interface Payload {
  summary?: Omit<Awaited<ReturnType<typeof stats>>, 'profile'>
  counts: { movieCount: number; seriesCount: number }
  sessions: Playing[]
  tasks: Task[]
  libraries: string[]
  latest: Item[]
  matches: Record<string, Item | null>
}
export class Snapshot {
  private save = createQueue()
  private data: Payload = {
    counts: { movieCount: 0, seriesCount: 0 },
    sessions: [],
    tasks: [],
    libraries: [],
    latest: [],
    matches: {},
  }
  private syncedAt: number | null = null
  constructor(
    private db: Database,
    private client: EmbyClient,
    private mock: boolean,
  ) {}
  async load() {
    const row = await this.db.query.snapshots.findFirst()
    if (row) {
      this.data = { ...this.data, ...JSON.parse(row.payloadJson) }
      this.syncedAt = row.syncedAt
    }
  }
  status(connected: boolean): EmbyStatus {
    return {
      connected,
      lastSyncedAt: this.syncedAt,
      source: connected ? (this.mock ? 'mock' : 'emby') : 'snapshot',
    }
  }
  private store(value: Partial<Payload>) {
    return this.save(async () => {
      const data = { ...this.data, ...value, matches: { ...this.data.matches, ...value.matches } }
      const row = {
        ...data.counts,
        syncedAt: Date.now(),
        payloadJson: JSON.stringify(data),
      }
      await this.db.insert(snapshots).values(row).onConflictDoUpdate({ target: snapshots.id, set: row })
      this.data = data
      this.syncedAt = row.syncedAt
    })
  }
  async summary(connected: boolean) {
    if (!connected && this.data.summary) return this.data.summary
    const { dailyHours30d, hours7d, hot7d, friends7d } = await stats(
      this.db,
      this.client,
      undefined,
      connected,
    )
    const value = { dailyHours30d, hours7d, hot7d, friends7d }
    if (connected) await this.store({ summary: value })
    return value
  }
  async read<K extends Exclude<keyof Payload, 'matches' | 'summary'>>(key: K) {
    let value: Payload[K]
    try {
      value = (await this.client[key]()) as Payload[K]
    } catch {
      return { value: this.data[key], embyStatus: this.status(false) }
    }
    await this.store({ [key]: value })
    return { value, embyStatus: this.status(true) }
  }
  async find(m: Media) {
    const key = m.mediaType + ':' + m.tmdbId
    let match: Item | null
    try {
      match = await this.client.find(m)
    } catch {
      return (
        this.data.matches[key] ??
        this.data.latest.find((i) => i.tmdbId === m.tmdbId && i.mediaType === m.mediaType) ??
        null
      )
    }
    if (match || this.data.matches[key]) await this.store({ matches: { [key]: match } })
    return match
  }
}
