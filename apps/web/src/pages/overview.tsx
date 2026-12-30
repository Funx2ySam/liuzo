import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import type { Overview as Data } from '@liuzo/shared'
import { Table, TableHeader, TableBody, TableRow, TableCell, TableHead } from '@/components/ui/table'
import { EmptySeatIllustration } from '@/components/illustrations'
import { Picture } from '@/components/common'
import { Progress } from '@/components/progress'
import { daysAgo } from '@/lib/utils'

function hourTicks(peak: number) {
  if (peak <= 12) return [0, 4, 8, 12]
  const target = peak / 4
  const scale = 10 ** Math.floor(Math.log10(target))
  const step = [1, 2, 5, 10].map((n) => n * scale).find((n) => n >= target)!
  return Array.from({ length: Math.ceil(peak / step) + 1 }, (_, i) => i * step)
}

function History({ days }: { days: Data['dailyHours30d'] }) {
  const [table, setTable] = useState(false)
  const ticks = hourTicks(Math.max(...days.map((d) => d.hours)))
  const upper = ticks[ticks.length - 1]
  return (
    <section>
      <div className="section-bar">
        <h2>近 30 天观影时长</h2>
        <button className="link text-sm text-amber" onClick={() => setTable(!table)}>
          {table ? '看图表' : '看表格'}
        </button>
      </div>
      {table ? (
        <div className="history-table">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>日期</TableHead>
                <TableHead>小时</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...days].reverse().map((d) => (
                <TableRow key={d.date}>
                  <TableCell>{d.label}</TableCell>
                  <TableCell>{d.hours.toFixed(1)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="chart" role="img" aria-label="近 30 天每日观影时长，可切换表格查看">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={days} margin={{ top: 10, left: 0, right: 26, bottom: 0 }}>
              <defs>
                <linearGradient id="hours" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#d08a45" stopOpacity={0.34} />
                  <stop offset="100%" stopColor="#d08a45" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,.10)" />
              <XAxis
                dataKey="date"
                interval={0}
                tickFormatter={(_, i) => days[i]?.tick || ''}
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#b0aaa1', fontSize: 12 }}
                tickMargin={10}
              />
              <YAxis
                width={43}
                domain={[0, upper]}
                ticks={ticks}
                allowDecimals={false}
                tickFormatter={(v) => (v === upper ? v + ' 时' : String(v))}
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#b0aaa1', fontSize: 12 }}
              />
              <Tooltip
                cursor={{ stroke: '#ffffff44' }}
                content={({ active, payload }) => {
                  const d = payload?.[0]?.payload as Data['dailyHours30d'][number] | undefined
                  return active && d ? (
                    <div className="hint">
                      <strong>{d.hours.toFixed(1)} 小时</strong>
                      <span className="ml-2 text-soft">{d.label}</span>
                    </div>
                  ) : null
                }}
              />
              <Area
                type="monotone"
                dataKey="hours"
                stroke="#d08a45"
                strokeWidth={2.5}
                fill="url(#hours)"
                activeDot={{ r: 5, fill: '#f2c48c', stroke: '#2b2b2f' }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}
export default function Overview({ data }: { data: Data }) {
  const {
    metrics,
    nowPlaying: { lead, others },
    embyStatus,
    dailyHours30d,
    hot7d,
    friends7d,
  } = data
  const peak = Math.max(1, ...friends7d.map((f) => f.hours))
  return (
    <div className="overview">
      <div className="overview-row">
        <section className="stage" aria-label="正在播放">
          {lead ? (
            <>
              <Picture className="stage-image" src={lead.backdropUrl} fallback={lead.posterUrl} />
              <div className="stage-shade" />
              <div className="stage-caption">
                <p className="text-amber">
                  {lead.username}
                  {lead.paused ? '已暂停' : '正在看'}
                </p>
                <h1>{lead.title}</h1>
                <p className="text-[#ddd6cc] mb-[18px]">
                  {lead.deviceName}，还剩 {lead.remainingMinutes} 分钟
                </p>
                <Progress value={lead.progress} />
              </div>
            </>
          ) : (
            <div className="empty-stage">
              <EmptySeatIllustration />
              <p>{embyStatus.connected ? '现在空场' : '连上 Emby 后显示正在播放'}</p>
            </div>
          )}
        </section>
        <div className="side-stats">
          <div className="metrics">
            {(
              [
                ['电影', metrics.movieCount, '部'],
                ['剧集', metrics.seriesCount, '部'],
                ['近 7 天', metrics.hours7d, '小时'],
              ] as const
            ).map(([name, value, unit]) => (
              <div key={name}>
                <p>{name}</p>
                <div className="number">
                  {unit === '小时' ? value.toFixed(1) : value.toLocaleString('zh-CN')}
                  <small>{unit}</small>
                </div>
              </div>
            ))}
            <Link className="link" to="/admin/requests">
              <p>待处理求片</p>
              <div className="number">
                {metrics.pendingRequests}
                <small style={{ color: '#f2c48c' }}>去处理</small>
              </div>
            </Link>
          </div>
          {others.map((p) => (
            <div className="playing" key={p.id}>
              <Picture src={p.posterUrl} />
              <div className="flex-1 min-w-0">
                <h3>{p.title}</h3>
                <p className="text-muted text-sm mt-1 mb-3">
                  {[p.username, p.deviceName, p.isTranscoding && '转码中', p.paused && '已暂停']
                    .filter(Boolean)
                    .join('，')}
                </p>
                <Progress value={p.progress} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="overview-row">
        <div className="grid gap-11">
          <History days={dailyHours30d} />
          <section>
            <h2>近 7 天热门</h2>
            <div className="hot">
              {hot7d.slice(0, 4).map((m) => (
                <div className="min-w-0" key={m.title}>
                  <div className="poster">
                    <Picture src={m.posterUrl} alt={m.title} />
                  </div>
                  <h3>{m.title}</h3>
                  <p>{m.views} 人看过</p>
                </div>
              ))}
            </div>
            {!hot7d.length && <p className="text-muted">还没有观看记录。</p>}
          </section>
        </div>
        <section className="friends">
          <div className="section-bar">
            <h2>朋友们近 7 天</h2>
          </div>
          {friends7d.map((f) => (
            <div className="friend" key={f.userId}>
              <div className="flex justify-between gap-2">
                <span>{f.name}</span>
                <span className="text-muted text-sm">
                  {f.hours
                    ? f.hours.toFixed(1) + ' 小时'
                    : f.lastWatchedAt
                      ? daysAgo(f.lastWatchedAt) + ' 天没来'
                      : '没看'}
                </span>
              </div>
              <Progress value={(f.hours / peak) * 100} />
            </div>
          ))}
        </section>
      </div>
    </div>
  )
}
