import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import type { Board, RequestCard, TransitionInput, AdminTasks, Task } from '@liuzo/shared'
import { api, client, refresh, useData } from '@/lib/api'
import { time, when } from '@/lib/utils'
import { CopyButton, Feedback, Pending, Picture } from '@/components/common'
import { Progress } from '@/components/progress'
import { Button } from '@/components/ui/button'
import { Table, TableHeader, TableBody, TableRow, TableCell, TableHead } from '@/components/ui/table'

const board = '/admin/requests'
function Card({ card: r }: { card: RequestCard }) {
  const [ask, setAsk] = useState(false)
  const move = useMutation({
    mutationFn: (input: TransitionInput) => api(board + '/' + r.id, 'PATCH', input),
    onSuccess: () => refresh(board, '/admin/overview'),
  })
  const pending = r.status === 'pending',
    finding = r.status === 'finding'
  const copy = <CopyButton text={[r.title, r.year].filter(Boolean).join(' ')} label="复制片名" glass />
  return (
    <article className="glass request-card">
      <div className="flex gap-4">
        <div className="poster">
          <Picture src={r.posterUrl} alt={r.title} />
        </div>
        <div className="flex flex-col py-1 min-w-0">
          <h3>{r.title}</h3>
          <p className="text-muted text-[13px] mt-1">
            {[
              r.mediaType === 'tv' ? '剧集' : '电影',
              r.year,
              r.requestedSeasons.length ? '第 ' + r.requestedSeasons.join('、') + ' 季' : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p className="mt-2.5 text-[13px] text-[#dad4ca]">
            {new Intl.ListFormat('zh-CN').format(r.requesters)}，{when(r.createdAt)}
          </p>
          {r.status === 'fulfilled' && <p className="mt-auto text-success text-sm">已入库</p>}
          {r.status === 'unavailable' && (
            <p className="mt-auto text-coral text-sm">找不到：{r.unavailableReason}</p>
          )}
        </div>
      </div>
      {pending && (
        <div className="actions">
          <Button
            variant="primary"
            disabled={move.isPending}
            onClick={() => move.mutate({ action: 'start_finding' })}
          >
            开始找
          </Button>
          {copy}
        </div>
      )}
      {finding && (
        <>
          <div className="actions">
            {copy}
            <Button aria-expanded={ask} onClick={() => setAsk(!ask)}>
              找不到
            </Button>
          </div>
          <div className="flex items-center justify-between px-1.5">
            <span className="text-muted text-[13px]">入库后自动完成</span>
            <Button
              size="sm"
              variant="ghost"
              disabled={move.isPending}
              onClick={() => move.mutate({ action: 'mark_fulfilled' })}
            >
              手动完成
            </Button>
          </div>
          {ask && (
            <div className="border-t border-border pt-4">
              <p className="text-soft text-sm mb-3">告诉朋友原因</p>
              <div className="flex flex-wrap gap-2">
                {['没有资源', '画质太差', '还没上映'].map((reason) => (
                  <Button
                    size="sm"
                    key={reason}
                    disabled={move.isPending}
                    onClick={() => move.mutate({ action: 'mark_unavailable', reason })}
                  >
                    {reason}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
      <Feedback error={move.error} />
    </article>
  )
}
export function Requests() {
  const q = useData<Board>(board, 30000)
  const data = q.data
  if (!data) return <Pending error={q.error} retry={q.refetch} />
  return (
    <>
      <h1>求片</h1>
      <div className="kanban">
        {(
          [
            ['pending', '待处理', '都处理完了。'],
            ['finding', '正在找', '手上没有在找的片。'],
            ['done', '已完成', '还没有完成的请求。'],
          ] as const
        ).map(([key, title, hint]) => (
          <section key={key}>
            <h2>
              {title}
              <span className="ml-2 text-muted">{data[key].length}</span>
            </h2>
            {data[key].length ? (
              data[key].map((card) => <Card card={card} key={card.id} />)
            ) : (
              <p className="text-muted">{hint}</p>
            )}
          </section>
        ))}
      </div>
    </>
  )
}
const running = (t: Task) => t.state === 'Running' || t.state === 'Cancelling'
function duration(seconds: number | null) {
  if (seconds === null) return '—'
  if (seconds < 60) return seconds + ' 秒'
  return Math.floor(seconds / 60) + ' 分钟' + (seconds % 60 ? ' ' + (seconds % 60) + ' 秒' : '')
}
const tasks = '/admin/tasks'
export function Tasks({ connected }: { connected: boolean }) {
  const q = useQuery({
    queryKey: [tasks],
    queryFn: ({ signal }) => api<AdminTasks>(tasks, 'GET', undefined, signal),
    refetchInterval: (q) =>
      q.state.data?.embyStatus.connected && q.state.data.groups.some((g) => g.tasks.some(running))
        ? 1000
        : 15000,
  })
  const control = useMutation({
    mutationFn: (t: Task) =>
      api<AdminTasks>(tasks + '/' + encodeURIComponent(t.id) + (running(t) ? '/stop' : '/run'), 'POST'),
    onMutate: () => client.cancelQueries({ queryKey: [tasks] }),
    onSuccess: (result) => client.setQueryData([tasks], result),
    onError: () => refresh(tasks, '/admin/overview'),
  })
  if (!q.data) return <Pending error={q.error} retry={q.refetch} />
  const offline = !connected || !q.data.embyStatus.connected
  return (
    <>
      <h1>任务中心</h1>
      <Feedback error={control.error} />
      {q.data.groups.map((g) => (
        <section className="table-group" key={g.category}>
          <h2>{g.category}</h2>
          <Table className="tasks">
            <TableHeader>
              <TableRow>
                {['任务', '上次运行', '耗时', '结果', '操作'].map((h) => (
                  <TableHead key={h}>{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {g.tasks.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>{t.name}</TableCell>
                  <TableCell>
                    {t.lastRunAt ? when(t.lastRunAt) + ' ' + time(t.lastRunAt) : '—'}
                  </TableCell>
                  <TableCell>{duration(t.durationSeconds)}</TableCell>
                  <TableCell>
                    {running(t) ? (
                      <div className="task-progress">
                        <Progress value={t.progress ?? 0} />
                        {Math.round(t.progress ?? 0)}%
                      </div>
                    ) : t.error || t.result === 'Failed' ? (
                      <span className="text-coral">失败{t.error ? '：' + t.error : ''}</span>
                    ) : t.result === 'Completed' ? (
                      '完成'
                    ) : t.result === 'Cancelled' ? (
                      '已停止'
                    ) : (
                      t.result || '—'
                    )}
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      disabled={offline || control.isPending || t.state === 'Cancelling'}
                      onClick={() => control.mutate(t)}
                    >
                      {running(t) ? '停止' : '运行'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!g.tasks.length && <p className="text-muted py-4">暂无任务</p>}
        </section>
      ))}
    </>
  )
}
