import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import type { AdminUsers, Invite, PolicyInput, ResetLink, User } from '@liuzo/shared'
import { api, refresh, useData } from '@/lib/api'
import { copy, date, expiration, when } from '@/lib/utils'
import { CopyButton, Feedback, Pending, TicketCard } from '@/components/common'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Select } from '@/components/ui/select'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import {
  Dialog,
  DialogContent,
  DialogClose,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Table, TableHeader, TableBody, TableRow, TableCell, TableHead } from '@/components/ui/table'
const path = '/admin/users'
const invites = '/admin/invites'
function inviteNote(i: Invite) {
  if (i.status === 'used')
    return (i.usedByName || '朋友') + ' 已入座' + (i.usedAt ? '，' + date(i.usedAt) : '')
  if (i.status === 'expired') return '没人用，已过期'
  if (i.status === 'revoked') return '已作废'
  return '未使用，' + date(i.expiresAt) + '过期'
}
function Invitations({ items }: { items: Invite[] }) {
  const [revoke, setRevoke] = useState<string | null>(null)
  const action = useMutation({
    mutationFn: (code?: string) => api(code ? invites + '/' + code : invites, code ? 'DELETE' : 'POST'),
    onSuccess: async () => {
      setRevoke(null)
      await refresh(path)
    },
  })
  return (
    <section>
      <div className="section-bar">
        <h2>邀请码</h2>
        <Button variant="primary" disabled={action.isPending} onClick={() => action.mutate(undefined)}>
          留一个座
        </Button>
      </div>
      {!revoke && <Feedback error={action.error} />}
      <div className="tickets">
        {items.map((i) => (
          <TicketCard key={i.code} code={i.code} note={inviteNote(i)} active={i.status === 'active'}>
            {i.status === 'active' && (
              <>
                <CopyButton label="复制链接" text={new URL('/join/' + i.code, location.origin).href} />
                <Button
                  variant="ghost"
                  onClick={() => {
                    action.reset()
                    setRevoke(i.code)
                  }}
                >
                  作废
                </Button>
              </>
            )}
          </TicketCard>
        ))}
      </div>
      <Dialog
        open={!!revoke}
        onOpenChange={(open) => {
          if (!open) setRevoke(null)
        }}
      >
        <DialogContent>
          <DialogTitle>作废邀请码</DialogTitle>
          <DialogDescription className="my-5 text-muted">
            {revoke} 作废后，朋友将无法用这个链接入座。
          </DialogDescription>
          <Feedback error={action.error} />
          <div className="flex gap-3 justify-end">
            <DialogClose asChild>
              <Button variant="ghost">取消</Button>
            </DialogClose>
            <Button disabled={action.isPending} variant="danger" onClick={() => action.mutate(revoke!)}>
              确认作废
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
function Manage({ user: u, libraries, offline }: { user: User; libraries: string[]; offline: boolean }) {
  const userPath = path + '/' + u.id
  const update = useMutation({
    mutationFn: (input: PolicyInput) => api<User>(userPath, 'PATCH', input),
    onSuccess: () => refresh(path, '/admin/overview'),
  })
  const reset = useMutation({
    mutationFn: async () => {
      const data = await api<ResetLink>(userPath + '/reset-password', 'POST')
      return { url: data.resetUrl, copied: await copy(data.resetUrl) }
    },
  })
  const blocked = offline || update.isPending
  const validity: Record<string, string> = {
    forever: '长期',
    '30d': '30 天',
    '90d': '90 天',
    '1y': '1 年',
  }
  if (u.expiresAt) validity.current = expiration(u.expiresAt) + ' 到期'
  return (
    <SheetContent>
      <div className="section-bar">
        <SheetTitle className="text-[26px]">{u.displayName}</SheetTitle>
        <SheetClose asChild>
          <Button variant="ghost">完成</Button>
        </SheetClose>
      </div>
      <SheetDescription className="sr-only">管理用户的媒体库、播放限制和有效期</SheetDescription>
      <div className="manage">
        <fieldset>
          <legend>能看的媒体库</legend>
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 mt-5">
            {libraries.map((lib) => (
              <label key={lib} className="flex items-center gap-3 cursor-pointer">
                <Checkbox
                  disabled={blocked}
                  checked={u.allowedLibraries.includes(lib)}
                  onCheckedChange={(yes) =>
                    update.mutate({
                      allowedLibraries: yes
                        ? [...u.allowedLibraries, lib]
                        : u.allowedLibraries.filter((x) => x !== lib),
                    })
                  }
                />
                {lib}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-3">
          同时播放
          <Select
            label="同时播放"
            value={String(u.maxStreams)}
            options={{ 1: '1 台设备', 2: '2 台设备', 3: '3 台设备' }}
            disabled={blocked}
            onChange={(v) => update.mutate({ maxStreams: Number(v) })}
          />
        </div>
        <div className="grid gap-3">
          有效期
          <Select
            label="有效期"
            value={u.expiresAt ? 'current' : 'forever'}
            options={validity}
            disabled={blocked}
            onChange={(v) => {
              if (v !== 'current') update.mutate({ expireOption: v as PolicyInput['expireOption'] })
            }}
          />
        </div>
        {offline && <p className="text-coral">Emby 未连接，暂时无法修改权限。</p>}
        <div className="grid gap-3">
          <Button disabled={reset.isPending || offline} onClick={() => reset.mutate()}>
            {reset.data?.copied ? '重置链接已复制' : '重置密码'}
          </Button>
          {reset.data && !reset.data.copied && (
            <p className="select-all text-sm text-amber">{reset.data.url}</p>
          )}
          <Feedback error={reset.error} />
        </div>
        <div className="grid gap-3">
          <Button
            disabled={blocked}
            variant={u.isDisabled ? 'secondary' : 'danger'}
            onClick={() => update.mutate({ isDisabled: !u.isDisabled })}
          >
            {u.isDisabled ? '恢复账号' : '停用账号'}
          </Button>
          <p className="text-muted text-[13px]">停用后不能登录，观看记录会保留。</p>
        </div>
        <Feedback error={update.error} />
      </div>
    </SheetContent>
  )
}
export function Users() {
  const q = useData<AdminUsers>(path, 30000)
  const [id, setId] = useState('')
  if (!q.data) return <Pending error={q.error} retry={q.refetch} />
  const { users, invites, availableLibraries, embyStatus } = q.data
  const selected = users.find((u) => u.id === id)
  return (
    <>
      <h1>用户与邀请</h1>
      <Invitations items={invites} />
      <section className="table-group">
        <h2>用户</h2>
        <Table>
          <TableHeader>
            <TableRow>
              {['名字', '最近观看', '近 7 天', '同时播放', '有效期', '操作'].map((h) => (
                <TableHead key={h}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id}>
                <TableCell>
                  {u.displayName}
                  {u.isDisabled && <Badge className="text-coral ml-2">已停用</Badge>}
                </TableCell>
                <TableCell>
                  {u.isWatching ? <span className="text-amber">正在看</span> : when(u.lastWatchedAt)}
                </TableCell>
                <TableCell>{u.hours7d ? u.hours7d.toFixed(1) + ' 小时' : '没看'}</TableCell>
                <TableCell>{u.maxStreams} 台</TableCell>
                <TableCell>{expiration(u.expiresAt)}</TableCell>
                <TableCell>
                  <Button size="sm" onClick={() => setId(u.id)}>
                    管理
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
      <Sheet
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setId('')
        }}
      >
        {selected && (
          <Manage
            key={id}
            user={selected}
            libraries={availableLibraries}
            offline={!embyStatus.connected}
          />
        )}
      </Sheet>
    </>
  )
}
