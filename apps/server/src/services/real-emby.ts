import type { Media, Playing, Task } from '@liuzo/shared'
import type { Config } from '../config.js'
import { ApiError, offline } from '../core.js'
import { disabled, taken, type Activity, type EmbyClient, type Item, type Policy } from './emby.js'

interface RemotePolicy {
  IsAdministrator?: boolean
  IsDisabled?: boolean
  EnabledFolders?: string[]
  EnableAllFolders?: boolean
  SimultaneousStreamLimit?: number
}
interface RemoteUser {
  Id: string
  Name: string
  Policy: RemotePolicy
}
interface RemoteItem {
  Id: string
  Name: string
  Type: string
  ProductionYear?: number
  ProviderIds?: { Tmdb?: string }
  Overview?: string
  RunTimeTicks?: number
  SeriesName?: string
  SeriesId?: string
  IndexNumber?: number
}
interface RemoteSession {
  Id: string
  UserId: string
  UserName: string
  DeviceName: string
  NowPlayingItem?: RemoteItem
  PlayState?: { IsPaused?: boolean; PositionTicks?: number; PlayMethod?: string }
  TranscodingInfo?: object
}
interface RemoteTask {
  Id: string
  Name: string
  Category: string
  State: string
  CurrentProgressPercentage?: number
  LastExecutionResult?: {
    StartTimeUtc: string
    EndTimeUtc: string
    Status: string
    ErrorMessage?: string
    LongErrorMessage?: string
  }
}
interface Folder {
  ItemId: string
  Name: string
}
const authorization =
  'MediaBrowser Client="Liuzo", Device="Server", DeviceId="liuzo-server", Version="1.0"'
const pathId = encodeURIComponent
export class RealEmbyClient implements EmbyClient {
  constructor(private cfg: Config) {}
  private async call<T>(path: string, method = 'GET', body?: object): Promise<T> {
    try {
      const auth = path === '/Users/AuthenticateByName'
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Emby-Authorization': authorization,
      }
      if (!auth) headers['X-Emby-Token'] = this.cfg.embyKey
      const res = await fetch(this.cfg.embyUrl + path, {
        method,
        headers,
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(6000),
      })
      if (auth && [400, 401, 403].includes(res.status))
        throw new ApiError(401, 'INVALID_CREDENTIALS', '账号或密码错误')
      if (path === '/Users/New' && [400, 409].includes(res.status)) throw taken()
      if (!res.ok) offline()
      const text = await res.text()
      return (text ? JSON.parse(text) : undefined) as T
    } catch (e) {
      if (e instanceof ApiError) throw e
      return offline()
    }
  }
  async authenticate(Username: string, Pw: string) {
    const data = await this.call<{ User: RemoteUser }>('/Users/AuthenticateByName', 'POST', {
      Username,
      Pw,
    }).catch((e) => {
      if (e.code === 'INVALID_CREDENTIALS') return null
      throw e
    })
    if (!data) return null
    const { Id, Name, Policy: p } = data.User
    if (p.IsDisabled) throw disabled()
    const folders = await this.folders().catch(() => [])
    const allowedLibraries = p.EnableAllFolders
      ? folders.map((f) => f.Name)
      : (p.EnabledFolders ?? []).map(
          (id) => folders.find((f) => String(f.ItemId) === String(id))?.Name ?? id,
        )
    return {
      embyUserId: Id,
      username: Name,
      isAdmin: !!p.IsAdministrator,
      policy: { maxStreams: p.SimultaneousStreamLimit || 2, isDisabled: false, allowedLibraries },
    }
  }
  async createUser(Name: string, password: string, policy: Policy) {
    const { Id } = await this.call<RemoteUser>('/Users/New', 'POST', { Name })
    try {
      await this.password(Id, password)
      await this.policy(Id, policy)
    } catch (e) {
      // Leave a partially provisioned account inaccessible.
      await this.call('/Users/' + pathId(Id) + '/Policy', 'POST', { IsDisabled: true }).catch(() => {})
      throw e
    }
    return { embyUserId: Id, username: Name, isAdmin: false }
  }
  async password(id: string, NewPw: string, CurrentPw?: string) {
    const url = '/Users/' + pathId(id) + '/Password'
    if (CurrentPw === undefined) await this.call(url, 'POST', { ResetPassword: true })
    await this.call(url, 'POST', { NewPw, CurrentPw: CurrentPw ?? '' })
  }
  private folders() {
    return this.call<Folder[]>('/Library/VirtualFolders')
  }
  async libraries() {
    return (await this.folders()).map((f) => f.Name)
  }
  async policy(id: string, p: Policy) {
    const path = '/Users/' + pathId(id)
    const [{ Policy: existing }, folders] = await Promise.all([
      this.call<RemoteUser>(path),
      this.folders(),
    ])
    const EnabledFolders = p.allowedLibraries.map((v) => folders.find((f) => f.Name === v)?.ItemId || v)
    await this.call(path + '/Policy', 'POST', {
      ...existing,
      EnableAllFolders: false,
      EnabledFolders,
      SimultaneousStreamLimit: p.maxStreams,
      IsDisabled: p.isDisabled,
    })
  }
  async counts() {
    const c = await this.call<{ MovieCount: number; SeriesCount: number }>('/Items/Counts')
    return { movieCount: c.MovieCount, seriesCount: c.SeriesCount }
  }
  async sessions(): Promise<Playing[]> {
    const sessions = await this.call<RemoteSession[]>('/Sessions')
    return sessions.flatMap((s) => {
      const i = s.NowPlayingItem
      if (!i) return []
      const length = i.RunTimeTicks || 0,
        pos = s.PlayState?.PositionTicks || 0
      return [
        {
          id: s.Id,
          posterUrl: this.cfg.embyPublicUrl + '/Items/' + pathId(i.SeriesId || i.Id) + '/Images/Primary',
          backdropUrl:
            this.cfg.embyPublicUrl + '/Items/' + pathId(i.SeriesId || i.Id) + '/Images/Backdrop',
          embyUserId: s.UserId,
          username: s.UserName,
          deviceName: s.DeviceName,
          title: i.SeriesName ? i.SeriesName + ' 第 ' + i.IndexNumber + ' 集' : i.Name,
          embyItemId: i.Id,
          // An episode's provider ID belongs to the episode, not the parent series.
          tmdbId: i.Type === 'Episode' ? null : Number(i.ProviderIds?.Tmdb) || null,
          mediaType: i.Type === 'Movie' ? 'movie' : 'tv',
          progress: length ? Math.min(100, Math.round((pos * 100) / length)) : 0,
          remainingMinutes: Math.max(0, Math.ceil((length - pos) / 6e8)),
          isTranscoding: s.PlayState?.PlayMethod === 'Transcode' || !!s.TranscodingInfo,
          paused: !!s.PlayState?.IsPaused,
        },
      ]
    })
  }
  async tasks(): Promise<Task[]> {
    return (await this.call<RemoteTask[]>('/ScheduledTasks')).map((t) => {
      const r = t.LastExecutionResult,
        start = Date.parse(r?.StartTimeUtc || ''),
        end = Date.parse(r?.EndTimeUtc || '')
      return {
        id: t.Id,
        name: t.Name,
        state: t.State,
        category: /library|媒体库/i.test(t.Category) ? '媒体库' : '维护',
        progress: t.CurrentProgressPercentage ?? null,
        lastRunAt: start || null,
        durationSeconds: r ? Math.round((end - start) / 1000) : null,
        result: r?.Status ?? null,
        error: r?.ErrorMessage || r?.LongErrorMessage || null,
      }
    })
  }
  async control(id: string, run: boolean) {
    await this.call('/ScheduledTasks/Running/' + pathId(id), run ? 'POST' : 'DELETE')
  }
  private async items(params: Record<string, string>): Promise<Item[]> {
    const query = new URLSearchParams({
      Recursive: 'true',
      IncludeItemTypes: 'Movie,Series',
      Fields: 'ProviderIds,Overview',
      ...params,
    })
    const { Items } = await this.call<{ Items: RemoteItem[] }>('/Items?' + query)
    return Items.map((i) => ({
      embyItemId: i.Id,
      tmdbId: Number(i.ProviderIds?.Tmdb) || 0,
      mediaType: i.Type === 'Series' ? 'tv' : 'movie',
      title: i.Name,
      originalTitle: null,
      year: i.ProductionYear || null,
      overview: i.Overview || '',
      posterUrl: this.cfg.embyPublicUrl + '/Items/' + pathId(i.Id) + '/Images/Primary',
      backdropUrl: null,
      totalSeasons: null,
      runtimeText: i.RunTimeTicks ? Math.round(i.RunTimeTicks / 6e8) + ' 分钟' : null,
    }))
  }
  latest() {
    return this.items({ SortBy: 'DateCreated', SortOrder: 'Descending', Limit: '20' })
  }
  async find(m: Media) {
    const type = { IncludeItemTypes: m.mediaType === 'movie' ? 'Movie' : 'Series' }
    const matches = (i: Item) =>
      i.mediaType === m.mediaType &&
      (i.tmdbId === m.tmdbId ||
        (!i.tmdbId && i.title === m.title && m.year !== null && i.year === m.year))
    const first = await this.items({ ...type, AnyProviderIdEquals: 'tmdb.' + m.tmdbId, Limit: '5' })
    return (
      first.find(matches) ??
      (await this.items({ ...type, SearchTerm: m.title, Limit: '20' })).find(matches) ??
      null
    )
  }
  async activity(embyUserId?: string): Promise<Activity[] | null> {
    if (!this.cfg.reporting) return null
    const query =
      "SELECT DateCreated, UserId, ItemId, ItemName, PlayDuration FROM PlaybackActivity WHERE DateCreated >= datetime('now','-30 days') ORDER BY DateCreated DESC"
    type Response = { results?: unknown[][]; Results?: unknown[][]; message?: string }
    for (const path of [
      '/user_usage_stats/SubmitCustomQuery',
      '/Plugins/PlaybackReporting/Report/Query',
    ]) {
      try {
        const data = await this.call<Response>(path, 'POST', {
          CustomQueryString: query,
          CustomQuery: query,
        })
        const rows = data.results ?? data.Results
        if (!Array.isArray(rows)) continue
        const activity: Activity[] = rows.map(([time, user, id, name, duration]) => {
          const watchedAt = Date.parse(String(time)),
            durationSeconds = Number(duration)
          if (!Number.isFinite(watchedAt) || !Number.isFinite(durationSeconds) || !user) throw Error()
          return {
            watchedAt,
            embyUserId: String(user),
            tmdbId: null,
            mediaType: 'movie',
            embyItemId: String(id),
            title: String(name),
            durationSeconds,
            completed: false,
            posterUrl: this.cfg.embyPublicUrl + '/Items/' + pathId(String(id)) + '/Images/Primary',
          }
        })
        // Resolve the profile's runtimes or the weekly chart's catalog identities in batches.
        const normalize = (id: string) => id.replaceAll('-', '').toLowerCase()
        const weekStart = new Date()
        weekStart.setHours(0, 0, 0, 0)
        weekStart.setDate(weekStart.getDate() - 6)
        const relevant = activity.filter((a) =>
          embyUserId
            ? normalize(a.embyUserId) === normalize(embyUserId)
            : a.watchedAt >= weekStart.getTime(),
        )
        if (relevant.length) {
          const ids = [...new Set(relevant.map((a) => a.embyItemId))]
          const metadata = new Map<string, RemoteItem>()
          for (let i = 0; i < ids.length; i += 100) {
            const query = new URLSearchParams({
              Ids: ids.slice(i, i + 100).join(','),
              Fields: 'RunTimeTicks,ProviderIds',
            })
            const result = await this.call<{ Items: RemoteItem[] }>('/Items?' + query).catch(() => null)
            if (!result?.Items) break
            for (const item of result.Items) metadata.set(String(item.Id), item)
          }
          const shows = [
            ...new Set([...metadata.values()].flatMap((i) => (i.SeriesId ? [i.SeriesId] : []))),
          ]
          if (shows.length) {
            const series = await this.call<{ Items: RemoteItem[] }>(
              '/Items?' + new URLSearchParams({ Ids: shows.join(','), Fields: 'ProviderIds' }),
            ).catch(() => null)
            for (const item of series?.Items ?? []) metadata.set(String(item.Id), item)
          }
          for (const a of relevant) {
            const item = metadata.get(a.embyItemId)
            if (!item) continue
            const title = item.SeriesId ? metadata.get(String(item.SeriesId)) : item
            a.mediaType = item.Type === 'Episode' || item.Type === 'Series' ? 'tv' : 'movie'
            a.tmdbId = Number(title?.ProviderIds?.Tmdb) || null
            if (!embyUserId) a.title = title?.Name || item.SeriesName || a.title
            if (item.SeriesId)
              a.posterUrl =
                this.cfg.embyPublicUrl + '/Items/' + pathId(item.SeriesId) + '/Images/Primary'
            if (item.RunTimeTicks) a.runtimeSeconds = item.RunTimeTicks / 1e7
            a.completed = !!a.runtimeSeconds && a.durationSeconds >= a.runtimeSeconds * 0.9
          }
        }
        return activity
      } catch {
        continue
      }
    }
    return null
  }
}
