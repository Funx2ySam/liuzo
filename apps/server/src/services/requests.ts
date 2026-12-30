import { and, desc, eq, inArray } from 'drizzle-orm'
import type {
  Board,
  Media,
  MediaDetail,
  RequestInput,
  TransitionInput,
  RequestStatus,
} from '@liuzo/shared'
import type { Config } from '../config.js'
import type { Database } from '../db/index.js'
import { mediaRequests as requests, votes, users } from '../db/schema.js'
import { conflict, invalid, missing } from '../core.js'
import type { Snapshot } from './snapshot.js'
import type { TmdbClient } from './tmdb.js'
import { watchUrl, type TelegramNotifier } from './telegram.js'

const whereMedia = (m: RequestInput) =>
  and(eq(requests.tmdbId, m.tmdbId), eq(requests.mediaType, m.mediaType))
const unique = (values: number[]) => [...new Set(values)].sort((a, b) => a - b)
function media(r: Media): Media {
  const {
    tmdbId,
    mediaType,
    title,
    originalTitle,
    year,
    runtimeText,
    overview,
    posterUrl,
    backdropUrl,
    totalSeasons,
  } = r
  return {
    tmdbId,
    mediaType,
    title,
    originalTitle,
    year,
    runtimeText,
    overview,
    posterUrl,
    backdropUrl,
    totalSeasons,
  }
}
export class Requests {
  constructor(
    private db: Database,
    private cfg: Config,
    private tmdb: TmdbClient,
    private cache: Snapshot,
    private notify: TelegramNotifier,
  ) {}
  private async names(id: string) {
    const rows = await this.db
      .select({ name: users.displayName })
      .from(votes)
      .innerJoin(users, eq(votes.userId, users.id))
      .where(eq(votes.requestId, id))
    return rows.map((r) => r.name)
  }
  async detail(m: Media, uid: string, knownId?: string): Promise<MediaDetail> {
    const row = await this.db.query.mediaRequests.findFirst({ where: whereMedia(m) })
    const itemId = knownId || row?.embyItemId || (await this.cache.find(m))?.embyItemId
    const list = row ? await this.db.query.votes.findMany({ where: eq(votes.requestId, row.id) }) : []
    const mine = list.find((v) => v.userId === uid)
    const status =
      itemId || row?.status === 'fulfilled'
        ? 'in'
        : row?.status === 'unavailable'
          ? 'missing'
          : (row?.status ?? 'none')
    return {
      ...media(m),
      requestId: row?.id ?? null,
      status,
      hasVoted: !!mine,
      voteCount: list.length,
      requestedSeasons: row?.requestedSeasonsJson ?? [],
      mySeasons: mine?.seasonsJson ?? [],
      unavailableReason: row?.unavailableReason ?? null,
      embyUrl: status === 'in' ? watchUrl(this.cfg, itemId ?? null) : null,
    }
  }
  async list(uid: string, mine: boolean) {
    const rows = await this.db.query.mediaRequests.findMany({
      where: mine
        ? inArray(
            requests.id,
            this.db.select({ id: votes.requestId }).from(votes).where(eq(votes.userId, uid)),
          )
        : inArray(requests.status, ['pending', 'finding']),
      orderBy: desc(requests.updatedAt),
    })
    return Promise.all(rows.map((m) => this.detail(m, uid)))
  }
  async vote(input: RequestInput, userId: string) {
    const m = await this.tmdb.detail(input.mediaType, input.tmdbId)
    const seasons = unique(input.seasons ?? (m.mediaType === 'tv' ? [1] : []))
    if (seasons.some((n) => n > (m.totalSeasons ?? 0))) invalid()
    const old = await this.db.query.mediaRequests.findFirst({ where: whereMedia(m) })
    if (old?.status === 'fulfilled' || (await this.cache.find(m))) conflict()
    const fresh = !old || old.status === 'unavailable'
    const id = await this.db.transaction(async (tx) => {
      let requestId = old?.id
      if (!requestId) {
        const [row] = await tx.insert(requests).values(m).returning()
        requestId = row.id
      } else if (fresh) await tx.delete(votes).where(eq(votes.requestId, requestId))
      await tx
        .insert(votes)
        .values({ requestId, userId, seasonsJson: seasons })
        .onConflictDoUpdate({ target: [votes.requestId, votes.userId], set: { seasonsJson: seasons } })
      const all = await tx.select().from(votes).where(eq(votes.requestId, requestId))
      const requestedSeasonsJson = unique(all.flatMap((v) => v.seasonsJson))
      await tx
        .update(requests)
        .set({
          requestedSeasonsJson,
          updatedAt: Date.now(),
          ...(fresh
            ? {
                status: 'pending' as const,
                unavailableReason: null,
                notifiedAt: null,
                createdAt: Date.now(),
              }
            : {}),
        })
        .where(eq(requests.id, requestId))
      return requestId
    })
    if (fresh) {
      const row =
        (await this.db.query.mediaRequests.findFirst({ where: eq(requests.id, id) })) ?? missing()
      await this.notify.send('request_created', row, await this.names(id))
    }
    return this.detail(m, userId)
  }
  async withdraw(input: RequestInput, userId: string) {
    const row = (await this.db.query.mediaRequests.findFirst({ where: whereMedia(input) })) ?? missing()
    if (row.status === 'fulfilled') conflict()
    await this.db.transaction(async (tx) => {
      const deleted = await tx
        .delete(votes)
        .where(and(eq(votes.requestId, row.id), eq(votes.userId, userId)))
        .returning()
      if (!deleted.length) missing()
      const left = await tx.select().from(votes).where(eq(votes.requestId, row.id))
      if (!left.length) await tx.delete(requests).where(eq(requests.id, row.id))
      else
        await tx
          .update(requests)
          .set({
            requestedSeasonsJson: unique(left.flatMap((v) => v.seasonsJson)),
            updatedAt: Date.now(),
          })
          .where(eq(requests.id, row.id))
    })
    return this.detail(row, userId)
  }
  async board(): Promise<Board> {
    const result: Board = { pending: [], finding: [], done: [] }
    for (const r of await this.db.query.mediaRequests.findMany({ orderBy: desc(requests.createdAt) })) {
      const {
        id,
        status,
        createdAt,
        updatedAt,
        unavailableReason,
        requestedSeasonsJson: requestedSeasons,
      } = r
      result[status === 'pending' || status === 'finding' ? status : 'done'].push({
        ...media(r),
        id,
        status,
        createdAt,
        updatedAt,
        requestedSeasons,
        unavailableReason,
        requesters: await this.names(id),
      })
    }
    return result
  }
  async transition(id: string, input: TransitionInput, itemId?: string) {
    const r = (await this.db.query.mediaRequests.findFirst({ where: eq(requests.id, id) })) ?? missing()
    const status: RequestStatus =
      input.action === 'start_finding'
        ? 'finding'
        : input.action === 'mark_fulfilled'
          ? 'fulfilled'
          : 'unavailable'
    if (r.status !== 'pending' && (r.status !== 'finding' || status === 'finding')) conflict()
    const embyItemId =
      status === 'fulfilled' ? (itemId ?? (await this.cache.find(r))?.embyItemId ?? null) : null
    const [updated] = await this.db
      .update(requests)
      .set({
        status,
        embyItemId,
        unavailableReason: status === 'unavailable' ? input.reason || '没有资源' : null,
        updatedAt: Date.now(),
      })
      .where(and(eq(requests.id, id), eq(requests.status, r.status)))
      .returning()
    if (!updated) conflict()
    if (status !== 'finding') {
      const sent = await this.notify.send(
        status === 'fulfilled' ? 'request_fulfilled' : 'request_unavailable',
        updated,
        await this.names(id),
      )
      if (sent.status === 'sent')
        await this.db.update(requests).set({ notifiedAt: Date.now() }).where(eq(requests.id, id))
    }
    return { id, status }
  }
}
