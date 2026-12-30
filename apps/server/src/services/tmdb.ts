import type { Media, MediaType } from '@liuzo/shared'
import type { Config } from '../config.js'
import { ApiError, missing } from '../core.js'
import { films } from './fixtures.js'

export interface TmdbClient {
  search(q: string): Promise<Media[]>
  detail(type: MediaType, id: number): Promise<Media>
}
export class MockTmdbClient implements TmdbClient {
  async search(q: string) {
    return films.filter((f) => f.title.includes(q))
  }
  async detail(type: MediaType, id: number) {
    return films.find((f) => f.mediaType === type && f.tmdbId === id) ?? missing()
  }
}
interface TmdbItem {
  id: number
  media_type: MediaType
  title?: string
  name?: string
  original_title?: string
  original_name?: string
  release_date?: string
  first_air_date?: string
  runtime?: number
  number_of_seasons?: number
  poster_path?: string
  backdrop_path?: string
  overview?: string
}
export class RealTmdbClient implements TmdbClient {
  constructor(private cfg: Config) {}
  private async get<T>(path: string, query = ''): Promise<T> {
    const params = new URLSearchParams({ api_key: this.cfg.tmdbKey, language: 'zh-CN' })
    if (query) params.set('query', query)
    try {
      const r = await fetch(this.cfg.tmdbUrl + path + '?' + params, {
        signal: AbortSignal.timeout(6000),
      })
      if (r.status === 404) missing()
      if (!r.ok) throw Error()
      return (await r.json()) as T
    } catch (e) {
      if (e instanceof ApiError) throw e
      throw new ApiError(503, 'TMDB_UNAVAILABLE', '无法连接 TMDB')
    }
  }
  private map(i: TmdbItem, mediaType = i.media_type): Media {
    const img = this.cfg.imageUrl
    return {
      tmdbId: i.id,
      mediaType,
      title: i.title || i.name || '',
      originalTitle: i.original_title || i.original_name || null,
      year: Number((i.release_date || i.first_air_date)?.slice(0, 4)) || null,
      runtimeText: i.runtime
        ? i.runtime + ' 分钟'
        : i.number_of_seasons
          ? '共 ' + i.number_of_seasons + ' 季'
          : null,
      totalSeasons: i.number_of_seasons ?? null,
      overview: i.overview || '',
      posterUrl: i.poster_path ? img + '/w500' + i.poster_path : '',
      backdropUrl: i.backdrop_path ? img + '/w1280' + i.backdrop_path : null,
    }
  }
  async search(q: string) {
    return (await this.get<{ results: TmdbItem[] }>('/search/multi', q)).results
      .filter((r) => ['movie', 'tv'].includes(r.media_type))
      .map((r) => this.map(r))
  }
  async detail(type: MediaType, id: number) {
    return this.map(await this.get<TmdbItem>('/' + type + '/' + id), type)
  }
}
