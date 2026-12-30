import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { eq, sql } from 'drizzle-orm'
import type { Media, Playing, Task } from '@liuzo/shared'
import type { Database } from '../db/index.js'
import { users } from '../db/schema.js'
import { missing, offline, ApiError } from '../core.js'
import { demoTasks, films, libraries, playing } from './fixtures.js'

export interface Policy {
  allowedLibraries: string[]
  maxStreams: number
  isDisabled: boolean
}
export interface Identity {
  embyUserId: string
  username: string
  isAdmin: boolean
  mockPasswordHash?: string
  policy?: Policy
}
export interface Item extends Media {
  embyItemId: string
}
export interface Activity {
  tmdbId: number | null
  mediaType: Media['mediaType']
  embyUserId: string
  embyItemId: string
  title: string
  watchedAt: number
  durationSeconds: number
  runtimeSeconds?: number
  completed: boolean
  posterUrl: string | null
}
export interface EmbyClient {
  authenticate(name: string, password: string): Promise<Identity | null>
  createUser(name: string, password: string, policy: Policy): Promise<Identity>
  policy(id: string, policy: Policy): Promise<void>
  password(id: string, password: string, current?: string): Promise<void>
  counts(): Promise<{ movieCount: number; seriesCount: number }>
  sessions(): Promise<Playing[]>
  libraries(): Promise<string[]>
  tasks(): Promise<Task[]>
  control(id: string, run: boolean): Promise<void>
  latest(): Promise<Item[]>
  find(m: Media): Promise<Item | null>
  activity(embyUserId?: string): Promise<Activity[] | null>
}
export const disabled = () => new ApiError(403, 'ACCOUNT_DISABLED', '账号已停用或已到期')
export const taken = () => new ApiError(409, 'USERNAME_TAKEN', '用户名已存在')
const derive = promisify(scrypt)
async function hash(secret: string, salt = randomBytes(16).toString('hex')) {
  return salt + ':' + ((await derive(secret, salt, 64)) as Buffer).toString('hex')
}
export class MockEmbyClient implements EmbyClient {
  offline = false
  private jobs = demoTasks()
  private running = new Map<string, number>()
  items: Item[] = films.slice(0, 4).map((m) => ({ ...m, embyItemId: 'film-' + m.tmdbId }))
  constructor(private db: Database) {}
  private check() {
    if (this.offline) offline()
  }
  async authenticate(name: string, password: string) {
    this.check()
    const username = name.toLowerCase() === 'xiaolin' ? '小林' : name.toLowerCase()
    const row = await this.db.query.users.findFirst({
      where: eq(sql`lower(${users.username})`, username),
    })
    if (!row || !row.embyUserId.startsWith('mock-')) return null
    const saved = row.mockPasswordHash
    if (
      saved
        ? !timingSafeEqual(Buffer.from(saved), Buffer.from(await hash(password, saved.split(':')[0])))
        : password !== 'liuzo-demo'
    )
      return null
    return { embyUserId: row.embyUserId, username: row.username, isAdmin: row.isAdmin }
  }
  async createUser(username: string, password: string) {
    this.check()
    if (username.toLowerCase() === 'xiaolin') throw taken()
    return {
      username,
      embyUserId: 'mock-' + randomUUID(),
      isAdmin: false,
      mockPasswordHash: await hash(password),
    }
  }
  async password(id: string, password: string) {
    this.check()
    await this.db
      .update(users)
      .set({ mockPasswordHash: await hash(password), updatedAt: Date.now() })
      .where(eq(users.embyUserId, id))
  }
  async policy() {
    this.check()
  }
  async counts() {
    this.check()
    return { movieCount: 1284, seriesCount: 216 }
  }
  async sessions() {
    this.check()
    return playing
  }
  async libraries() {
    this.check()
    return libraries
  }
  async tasks() {
    this.check()
    for (const t of this.jobs) {
      const start = this.running.get(t.id)
      if (!start) continue
      t.progress = Math.floor((Date.now() - start) / 100)
      if (t.progress >= 100) {
        Object.assign(t, {
          state: 'Idle',
          progress: null,
          lastRunAt: start,
          durationSeconds: 10,
          result: 'Completed',
          error: null,
        })
        this.running.delete(t.id)
      }
    }
    return this.jobs
  }
  async control(id: string, run: boolean) {
    this.check()
    const t = this.jobs.find((t) => t.id === id) ?? missing()
    t.state = run ? 'Running' : 'Idle'
    t.progress = run ? 0 : null
    if (run) this.running.set(id, Date.now())
    else this.running.delete(id)
  }
  async latest() {
    this.check()
    return this.items
  }
  async find(m: Media) {
    this.check()
    return this.items.find((i) => i.tmdbId === m.tmdbId && m.mediaType === i.mediaType) ?? null
  }
  async activity() {
    return null
  }
}
