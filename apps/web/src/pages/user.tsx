import { useEffect, useState, useRef, type FormEvent } from 'react'
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import { ArrowLeft, ChevronLeft, ChevronRight, House, Search, UserRound, X } from 'lucide-react'
import { useMutation } from '@tanstack/react-query'
import type { AuthUser, Home, Media, MediaDetail, MediaStatus, UserProfile } from '@liuzo/shared'
import { api, client, refresh, useData, useLogout } from '@/lib/api'
import { cn, initial, when } from '@/lib/utils'
import { Brand, CopyButton, Feedback, Pending, Picture, Validity } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Input, Password } from '@/components/ui/input'
const labels: Record<MediaStatus, string> = {
  in: '已入库',
  finding: '正在找',
  pending: '等待处理',
  missing: '找不到',
  none: '未入库',
}
const url = (m: Pick<Media, 'mediaType'> & { tmdbId: number | null }) =>
  '/media/' + m.mediaType + '/' + m.tmdbId
function meta(m: Media, short = false) {
  return [m.mediaType === 'tv' ? '剧集' : '电影', m.year, !short && m.runtimeText]
    .filter(Boolean)
    .join(' · ')
}
export function UserLayout() {
  const account = useOutletContext<AuthUser>()
  const { pathname } = useLocation()
  const home = pathname === '/',
    detail = pathname.startsWith('/media/')
  return (
    <div className={home || detail ? 'cinema' : 'ambient cinema'}>
      <header className={cn('wrap user-head', !home && 'desktop-head')}>
        <Brand to="/" />
        <div className="flex items-center gap-3">
          <nav className="nav-pill" aria-label="主导航">
            <NavLink to="/">首页</NavLink>
            <NavLink to="/search">求片</NavLink>
          </nav>
          <NavLink to="/me" aria-label="我的账号" className="avatar">
            {initial(account.displayName)}
          </NavLink>
        </div>
      </header>
      <Outlet />
      {!detail && (
        <nav aria-label="移动导航" className="dock">
          <NavLink aria-label="首页" to="/">
            <House />
          </NavLink>
          <NavLink to="/search">
            <Search size={20} />
            搜电影、剧集
          </NavLink>
          <NavLink aria-label="我的" to="/me">
            <UserRound />
          </NavLink>
        </nav>
      )}
    </div>
  )
}
function MediaCard({ m, mode }: { m: MediaDetail; mode: 'mine' | 'recent' | 'search' }) {
  return (
    <Link to={url(m)} state={{ back: true }} className="film">
      <div className="poster">
        <Picture src={m.posterUrl} alt={m.title} />
      </div>
      <h3>{m.title}</h3>
      {mode === 'recent' ? (
        <p>{meta(m, true)}</p>
      ) : (
        <p className="flex flex-wrap justify-between gap-x-1">
          <span className={'state-' + m.status}>{labels[m.status]}</span>
          {mode === 'search' && m.voteCount > 0 && <span>{m.voteCount} 人想看</span>}
        </p>
      )}
    </Link>
  )
}
function Shelf({
  title,
  items,
  mode,
}: {
  title: string
  items: MediaDetail[]
  mode: 'mine' | 'recent'
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [start, setStart] = useState(true),
    [end, setEnd] = useState(true)
  useEffect(() => {
    const el = ref.current!
    const measure = () => {
      setStart(el.scrollLeft < 1)
      setEnd(el.scrollWidth - el.scrollLeft - el.clientWidth < 2)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    el.addEventListener('scroll', measure)
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', measure)
    }
  }, [items])
  function move(direction: number) {
    const el = ref.current!
    el.scrollBy({
      left: direction * el.clientWidth * 0.9,
      behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth',
    })
  }
  return (
    <section className="relative">
      <h2>{title}</h2>
      <div className="shelf" ref={ref}>
        {items.length ? (
          items.map((m) => <MediaCard m={m} mode={mode} key={url(m)} />)
        ) : (
          <p className="text-muted">
            {mode === 'mine' ? '还没有请求。想看什么，搜一下就能求。' : '还没有新入库的影片。'}
          </p>
        )}
      </div>
      {!start && (
        <button className="shelf-arrow left-0" aria-label={title + '上一页'} onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
      )}
      {!end && (
        <button className="shelf-arrow right-0" aria-label={title + '下一页'} onClick={() => move(1)}>
          <ChevronRight />
        </button>
      )}
    </section>
  )
}
export function HomePage() {
  const q = useData<Home>('/user/home')
  if (!q.data) return <Pending error={q.error} retry={q.refetch} />
  const { hero, myRequests, recentAdded } = q.data
  const recent = recentAdded.filter((item) => !hero || url(item) !== url(hero))
  return (
    <main className="wrap home-page">
      {hero && (
        <>
          <div className="hero-art">
            <Picture src={hero.backdropUrl} fallback={hero.posterUrl} />
          </div>
          <section className="hero">
            <div>
              <p className="text-[#fbe3bf]">刚刚入库</p>
              <h1>{hero.title}</h1>
              <p className="text-[#ddd6cc] mt-2">{meta(hero)}</p>
            </div>
            <Button variant="primary" size="lg" asChild>
              <Link to={url(hero)} state={{ back: true }}>
                看看这部
              </Link>
            </Button>
          </section>
        </>
      )}
      <div className="shelves">
        <Shelf title="我的请求" items={myRequests} mode="mine" />
        <Shelf title="最近入库" items={recent.length ? recent : recentAdded} mode="recent" />
      </div>
    </main>
  )
}
export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const term = params.get('q') ?? ''
  const [input, setInput] = useState(term)
  const [composing, setComposing] = useState(false)
  useEffect(() => {
    if (composing || input.trim() === term) return
    const timer = setTimeout(
      () => setParams(input.trim() ? { q: input.trim() } : {}, { replace: true }),
      260,
    )
    return () => clearTimeout(timer)
  }, [input, composing, term, setParams])
  const q = useData<MediaDetail[]>('/user/search?q=' + encodeURIComponent(term))
  return (
    <main className="wrap search-page">
      <h1>想看什么</h1>
      <div className="search-box">
        <Search size={22} />
        <Input
          aria-label="搜索电影或剧集"
          placeholder="输入片名，比如「灯」"
          value={input}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={() => setComposing(false)}
          onChange={(e) => setInput(e.target.value)}
          maxLength={200}
        />
        {input && (
          <button aria-label="清空" onClick={() => setInput('')}>
            <X size={18} />
          </button>
        )}
      </div>
      {!q.data ? (
        <Pending error={q.error} retry={q.refetch} />
      ) : q.data.length ? (
        <section>
          <h2>{term ? '搜索结果' : '大家想看'}</h2>
          <div className="search-grid">
            {q.data.map((m) => (
              <MediaCard key={url(m)} m={m} mode="search" />
            ))}
          </div>
        </section>
      ) : (
        <div className="text-center py-16">
          <h2>{term ? '没找到「' + term + '」' : '还没有求片'}</h2>
          <p className="mt-3 text-muted">
            {term ? '换个译名，或者用原名再搜一次。' : '搜一下想看的电影或剧集。'}
          </p>
        </div>
      )}
    </main>
  )
}
export function MediaPage() {
  const { type, id } = useParams()
  const path = '/user/media/' + encodeURIComponent(type!) + '/' + encodeURIComponent(id!)
  const detail = useData<MediaDetail>(path)
  const navigate = useNavigate(),
    location = useLocation()
  const [selected, set] = useState([1])
  const change = useMutation({
    mutationFn: (m: MediaDetail) => {
      if (m.status === 'pending' && m.hasVoted)
        return api<MediaDetail>('/user/requests/' + m.mediaType + '/' + m.tmdbId, 'DELETE')
      return api<MediaDetail>('/user/requests', 'POST', {
        tmdbId: m.tmdbId,
        mediaType: m.mediaType,
        ...(m.mediaType === 'tv'
          ? {
              seasons:
                m.status === 'none'
                  ? selected
                  : m.mySeasons.length
                    ? m.mySeasons
                    : m.requestedSeasons.length
                      ? m.requestedSeasons
                      : [1],
            }
          : {}),
      })
    },
    onSuccess: (m) => {
      client.setQueryData([path], m)
      void refresh('/user/home')
      void client.invalidateQueries({
        predicate: (q) => String(q.queryKey[0]).startsWith('/user/search'),
      })
    },
    onError: () => void detail.refetch(),
  })
  const m = detail.data
  const back = (
    <button
      className="back"
      aria-label="返回"
      onClick={() => (location.state?.back ? navigate(-1) : navigate('/', { replace: true }))}
    >
      <ArrowLeft size={21} />
      <span>返回</span>
    </button>
  )
  if (!m)
    return (
      <main className="wrap detail">
        {back}
        <Pending error={detail.error} retry={detail.refetch} />
      </main>
    )
  const tv = m.status === 'none' && !!m.totalSeasons
  const [action, note] = {
    in: ['去 Emby 观看', ''],
    none: [tv && !selected.length ? '先选一季' : '求这部片', ''],
    pending: m.hasVoted
      ? ['撤回请求', '已经求了，入库后会通知你']
      : ['我也想看', '已有 ' + m.voteCount + ' 人求过这部片'],
    finding: ['正在找，入库后通知你', m.voteCount + ' 人想看'],
    missing: ['再求一次', '这次没找到，原因是' + (m.unavailableReason || '没有资源')],
  }[m.status]
  return (
    <main className="wrap detail">
      <div className="detail-bg">
        <Picture src={m.posterUrl} fallback={m.backdropUrl} />
      </div>
      {back}
      <div className="detail-layout">
        <div className="poster">
          <Picture src={m.posterUrl} fallback={m.backdropUrl} alt={m.title} />
        </div>
        <div className="story">
          <div>
            <p className={'state-' + m.status}>{labels[m.status]}</p>
            <h1>{m.title}</h1>
            <p className="text-[#cfc8be]">{meta(m)}</p>
            <p className="synopsis">{m.overview}</p>
          </div>
          {tv && (
            <section>
              <h2 className="text-[15px] mb-3">想看哪几季</h2>
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: m.totalSeasons! }, (_, i) => i + 1).map((n) => (
                  <Button
                    aria-pressed={selected.includes(n)}
                    className="season"
                    key={n}
                    onClick={() => set((s) => (s.includes(n) ? s.filter((k) => k !== n) : [...s, n]))}
                  >
                    第 {n} 季
                  </Button>
                ))}
              </div>
            </section>
          )}
          <div className="media-action">
            {m.status === 'in' && m.embyUrl ? (
              <Button asChild size="lg" variant="primary">
                <a target="_blank" rel="noreferrer" href={m.embyUrl}>
                  {action}
                </a>
              </Button>
            ) : (
              <Button
                size="lg"
                variant={
                  m.status === 'none' || (m.status === 'pending' && !m.hasVoted)
                    ? 'primary'
                    : 'secondary'
                }
                disabled={
                  m.status === 'finding' ||
                  m.status === 'in' ||
                  (tv && !selected.length) ||
                  change.isPending
                }
                onClick={() => change.mutate(m)}
              >
                {action}
              </Button>
            )}
            {note && <span>{note}</span>}
            <Feedback error={change.error} />
          </div>
        </div>
      </div>
    </main>
  )
}
function Account({ address }: { address: string }) {
  const [open, toggle] = useState(false)
  const logout = useLogout()
  const save = useMutation({ mutationFn: (body: object) => api('/user/password', 'POST', body) })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate(Object.fromEntries(new FormData(event.currentTarget)))
  }
  return (
    <section className="account">
      <h2>账号</h2>
      <div className="glass">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-muted text-sm mb-1">服务器地址</p>
            {address}
          </div>
          <CopyButton text={address} />
        </div>
        <div>
          <button
            className="link w-full text-left"
            aria-expanded={open}
            onClick={() => {
              toggle(!open)
              save.reset()
            }}
          >
            修改密码
          </button>
          {open &&
            (save.isSuccess ? (
              <p className="mt-4 text-success">密码已更新，下次登录请用新密码。</p>
            ) : (
              <form className="credentials mt-5" onSubmit={submit}>
                <Password label="当前密码" name="currentPassword" />
                <Password
                  label="新密码"
                  name="newPassword"
                  autoComplete="new-password"
                  minLength={8}
                  placeholder="至少 8 位"
                />
                <Feedback error={save.error} />
                <Button type="submit" disabled={save.isPending} variant="primary">
                  保存
                </Button>
              </form>
            ))}
        </div>
        <div>
          <button
            className="text-coral w-full text-left"
            disabled={logout.isPending}
            onClick={() => logout.mutate()}
          >
            退出登录
          </button>
          <Feedback error={logout.error} />
        </div>
      </div>
    </section>
  )
}
export function Profile() {
  const q = useData<UserProfile>('/user/me')
  if (!q.data) return <Pending error={q.error} retry={q.refetch} />
  const { user, stats, recentlyWatched, embyPublicUrl } = q.data
  return (
    <main className="wrap profile">
      <div className="summary">
        <div className="flex items-center gap-5">
          <span className="avatar">{initial(user.displayName)}</span>
          <div>
            <h1>{user.displayName}</h1>
            <p className="text-muted mt-1">
              <Validity at={user.expiresAt} />
            </p>
          </div>
        </div>
        <div className="profile-stats">
          <div>
            <p>近 30 天看了</p>
            <div className="number">
              {stats.hours30d}
              <small>小时</small>
            </div>
          </div>
          <div>
            <p>看完</p>
            <div className="number">
              {stats.completedCount30d}
              <small>部</small>
            </div>
          </div>
        </div>
      </div>
      <div className="profile-sections">
        <section>
          <h2>最近看过</h2>
          <div className="shelf">
            {recentlyWatched.length === 0 && <p className="text-muted">还没有观看记录。</p>}
            {recentlyWatched.map((m) => {
              const body = (
                <>
                  <div className="poster">
                    <Picture alt={m.title} src={m.posterUrl} />
                  </div>
                  <h3>{m.title}</h3>
                  <p>{when(m.watchedAt)}</p>
                </>
              )
              return m.tmdbId ? (
                <Link className="film" key={m.embyItemId} to={url(m)} state={{ back: true }}>
                  {body}
                </Link>
              ) : (
                <div className="film" key={m.embyItemId}>
                  {body}
                </div>
              )
            })}
          </div>
        </section>
        <Account address={embyPublicUrl} />
      </div>
    </main>
  )
}
