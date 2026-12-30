import { gte, desc } from 'drizzle-orm'
import type { Overview } from '@liuzo/shared'
import type { Database } from '../db/index.js'
import { watchLogs, type UserRow } from '../db/schema.js'
import { dateKey, DAY } from '../core.js'
import type { EmbyClient, Activity } from './emby.js'

const hours = (seconds: number) => Math.round(seconds / 36) / 100
const sum = (rows: Activity[]) => hours(rows.reduce((n, r) => n + r.durationSeconds, 0))
const norm = (id: string) => id.replaceAll('-', '').toLowerCase()

function hotTitles(week: Activity[]): Overview['hot7d'] {
  const groups = new Map<string, Overview['hot7d'][number]>()
  for (const row of week) {
    // Older session samples store the episode label instead of the series title.
    const base = row.title.replace(/\s+第\s*\d+\s*集$/u, '')
    const key = row.mediaType + ':' + (row.tmdbId ? 'tmdb:' + row.tmdbId : 'title:' + base)
    let item = groups.get(key)
    if (!item) {
      item = { title: base, posterUrl: row.posterUrl, views: 0, hours: 0 }
      groups.set(key, item)
    } else if (base === row.title) {
      item.title = base
      item.posterUrl = row.posterUrl ?? item.posterUrl
    }
    item.views++
    item.hours += row.durationSeconds / 3600
  }
  return [...groups.values()]
    .sort((a, b) => b.views - a.views)
    .slice(0, 10)
    .map((item) => ({ ...item, hours: Math.round(item.hours * 100) / 100 }))
}

export async function stats(db: Database, client: EmbyClient, user?: UserRow, connected = true) {
  const now = Date.now(),
    days = Array.from({ length: 30 }, (_, i) => dateKey(now - (29 - i) * DAY))
  const people = await db.query.users.findMany()
  const byId = new Map(people.map((p) => [p.id, p.embyUserId]))
  const plugin = connected ? await client.activity(user?.embyUserId).catch(() => null) : null
  const local = await db.query.watchLogs.findMany({
    where: gte(watchLogs.dateKey, days[0]),
    orderBy: desc(watchLogs.watchedAt),
  })
  const rows: Activity[] =
    plugin?.filter((r) => dateKey(r.watchedAt) >= days[0]) ??
    local.map((r) => ({ ...r, embyUserId: byId.get(r.userId)! }))
  const own = (person: UserRow) => (r: Activity) => norm(r.embyUserId) === norm(person.embyUserId)
  const personal = user ? rows.filter(own(user)) : []
  const recent = new Map<string, Activity>()
  for (const r of personal) if (!recent.has(r.embyItemId)) recent.set(r.embyItemId, r)
  const week = rows.filter((r) => dateKey(r.watchedAt) >= days[23])
  return {
    profile: {
      stats: {
        hours30d: sum(personal),
        completedCount30d:
          plugin && personal.some((r) => r.runtimeSeconds)
            ? personal.filter((r) => r.completed).length
            : local.filter((r) => r.userId === user?.id && r.completed).length,
      },
      recentlyWatched: [...recent.values()].slice(0, 10),
    },
    hours7d: sum(week),
    dailyHours30d: days.map((date, i) => {
      const [, month, day] = date.split('-').map(Number)
      return {
        date,
        label: month + ' 月 ' + day + ' 日',
        tick: i % 7 === 1 ? month + '/' + day : '',
        hours: sum(rows.filter((r) => dateKey(r.watchedAt) === date)),
      }
    }),
    friends7d: people
      .filter((p) => !p.isAdmin)
      .map((p) => ({
        userId: p.id,
        name: p.displayName,
        hours: sum(week.filter(own(p))),
        lastWatchedAt: rows
          .filter(own(p))
          .reduce<number | null>((last, r) => Math.max(last ?? 0, r.watchedAt), p.lastWatchedAt),
      }))
      .sort((a, b) => b.hours - a.hours),
    hot7d: hotTitles(week),
  }
}
