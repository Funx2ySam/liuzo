import { lazy, Suspense } from 'react'
import { Navigate, NavLink, Routes, Route } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import type { Overview as OverviewData } from '@liuzo/shared'
import { api, refresh, useData, useLogout } from '@/lib/api'
import { time, when } from '@/lib/utils'
import { Brand, Feedback, Pending } from '@/components/common'
import { Tooltip } from '@/components/ui/tooltip'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Users } from './users'
import { Requests, Tasks } from './operations'
const Overview = lazy(() => import('./overview'))
const tabs = [
  ['/admin', '概览'],
  ['/admin/requests', '求片'],
  ['/admin/users', '用户与邀请'],
  ['/admin/tasks', '任务中心'],
]
export default function Admin() {
  const query = useData<OverviewData>('/admin/overview', 15000)
  const logout = useLogout()
  const connection = useMutation({
    mutationFn: (action: 'mock-offline' | 'reconnect') => api('/admin/emby/' + action, 'POST'),
    onSuccess: () => refresh('/admin/overview', '/admin/tasks', '/admin/users'),
  })
  const data = query.data
  const status = data?.embyStatus
  const at = status?.lastSyncedAt
  const indicator = (
    <span className="connection">
      <i className={status?.connected ? 'bg-success' : 'bg-coral'} />
      {!status ? '正在连接' : status.connected ? 'Emby 已连接' : 'Emby 未连接'}
    </span>
  )
  return (
    <div className="ambient">
      <div className="wrap admin-shell">
        <header className="admin-head">
          <Brand to="/admin" />
          <nav className="nav-pill" aria-label="管理">
            {tabs.map(([to, label]) => (
              <NavLink key={to} to={to} end>
                {label}
                {label === '求片' && !!data?.metrics.pendingRequests && (
                  <Badge className="text-amber">{data.metrics.pendingRequests}</Badge>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-5 text-muted text-sm">
            {status?.source === 'mock' ? (
              <Tooltip label="双击模拟 Emby 断开">
                <button
                  disabled={connection.isPending}
                  onDoubleClick={() => connection.mutate('mock-offline')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') connection.mutate('mock-offline')
                  }}
                >
                  {indicator}
                </button>
              </Tooltip>
            ) : (
              indicator
            )}
            <button className="link" disabled={logout.isPending} onClick={() => logout.mutate()}>
              退出
            </button>
          </div>
        </header>
        <Feedback error={logout.error || connection.error} />
        {status && !status.connected && (
          <aside className="offline" role="status">
            <p>
              <b>连不上 Emby。</b>
              {at ? '下面是' + when(at) + ' ' + time(at) + ' 的数据，' : '暂无同步数据，'}
              恢复前不能运行任务。
            </p>
            <Button
              variant="primary"
              disabled={connection.isPending}
              onClick={() => connection.mutate('reconnect')}
            >
              {connection.isPending ? '连接中…' : '重新连接'}
            </Button>
          </aside>
        )}
        <main>
          {!data ? (
            <Pending error={query.error} retry={query.refetch} />
          ) : (
            <Suspense fallback={<Pending />}>
              <Routes>
                <Route index element={<Overview data={data} />} />
                <Route path="requests" element={<Requests />} />
                <Route path="users" element={<Users />} />
                <Route path="tasks" element={<Tasks connected={data.embyStatus.connected} />} />
                <Route path="*" element={<Navigate to="/admin" replace />} />
              </Routes>
            </Suspense>
          )}
        </main>
      </div>
    </div>
  )
}
