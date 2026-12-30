import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { ArrowUpRight, Check } from 'lucide-react'
import type { AuthUser, InviteValidation, Registration } from '@liuzo/shared'
import { api, HttpError, signIn, useData } from '@/lib/api'
import { date } from '@/lib/utils'
import { Brand, CopyButton, Feedback, Pending, TicketCard } from '@/components/common'
import { EmptySeatIllustration, ProjectorStage } from '@/components/illustrations'
import { Button } from '@/components/ui/button'
import { Input, Password } from '@/components/ui/input'

function fields(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  return Object.fromEntries(new FormData(event.currentTarget))
}
function Username({ join = false, disabled = false }: { join?: boolean; disabled?: boolean }) {
  return (
    <label className="field-label">
      用户名
      <Input
        required
        pattern=".*\S.*"
        maxLength={100}
        disabled={disabled}
        name="username"
        autoComplete="username"
        placeholder={join ? '朋友们认得出的名字' : undefined}
      />
    </label>
  )
}
export function Login({ admin = false }: { admin?: boolean }) {
  const navigate = useNavigate()
  const [locked, setLocked] = useState(false)
  const login = useMutation({
    mutationFn: (values: object) =>
      api<AuthUser>(admin ? '/auth/admin/login' : '/auth/login', 'POST', values),
    onSuccess: (user) => {
      signIn(user)
      navigate(admin ? '/admin' : '/', { replace: true })
    },
    onError: (e) => {
      if (e instanceof HttpError && e.code === 'LOCKED') setLocked(true)
    },
  })
  useEffect(() => {
    if (locked) {
      const timer = setTimeout(() => {
        setLocked(false)
        login.reset()
      }, 900000)
      return () => clearTimeout(timer)
    }
  }, [locked, login.reset])
  const busy = locked || login.isPending
  const form = (
    <form className="auth-form" onSubmit={(e) => login.mutate(fields(e))}>
      <div>
        <h1>{admin ? '后台登录' : '回到你的座位'}</h1>
        {admin && <p className="mt-1 text-soft text-sm">用 Emby 管理员账号</p>}
      </div>
      <div className="credentials">
        <Username disabled={busy} />
        <Password disabled={busy} />
        <Feedback error={login.error} />
        <Button type="submit" size="lg" variant="primary" disabled={busy}>
          {login.isPending ? '登录中…' : admin ? '进入后台' : '登录'}
        </Button>
      </div>
      {admin ? (
        <Link to="/login" className="link text-center text-sm text-soft">
          不是管理员？去用户登录
        </Link>
      ) : (
        <p className="text-muted text-center text-[13px]">用你的 Emby 账号登录，忘了密码找管理员重置</p>
      )}
    </form>
  )
  return admin ? (
    <div className="booth-page">
      <header>
        <Brand />
      </header>
      <main>
        <div className="booth">
          <ProjectorStage />
          <section className="screen" aria-label="后台登录">
            {form}
          </section>
        </div>
      </main>
    </div>
  ) : (
    <main className="login">
      <div className="login-art">
        <Brand />
      </div>
      <div className="login-form">{form}</div>
    </main>
  )
}
export function Join() {
  const { code } = useParams()
  const path = '/invites/' + encodeURIComponent(code!)
  const invite = useData<InviteValidation>(path)
  const register = useMutation({
    mutationFn: (body: object) => api<Registration>(path + '/register', 'POST', body),
    onSuccess: (r) => signIn(r.user),
  })
  const result = register.data
  if (result)
    return (
      <main className="ambient centered">
        <section className="welcome">
          <span className="check-circle">
            <Check size={36} />
          </span>
          <div>
            <h1>{result.user.displayName}，坐好了</h1>
            <p className="text-muted mt-3">最后两步，装好客户端就能看。</p>
          </div>
          <div className="glass divide-y divide-white/10 px-6">
            <a
              className="flex items-center justify-between py-5 link"
              href={result.downloadUrl}
              target="_blank"
              rel="noreferrer"
            >
              <div>
                下载 Emby 客户端<p className="text-muted text-sm mt-1">手机、电视和电脑版</p>
              </div>
              <ArrowUpRight size={20} />
            </a>
            <div className="flex items-center justify-between gap-4 py-5">
              <div>
                填入服务器地址<p className="text-muted text-sm mt-1">{result.embyPublicUrl}</p>
              </div>
              <CopyButton text={result.embyPublicUrl} />
            </div>
          </div>
          <Button asChild size="lg" variant="primary">
            <Link to="/">先去逛逛</Link>
          </Button>
        </section>
      </main>
    )
  if (!invite.data) return <Pending error={invite.error} retry={invite.refetch} />
  if (
    invite.data.status !== 'valid' ||
    (register.error instanceof HttpError && register.error.code === 'INVALID_INVITE')
  )
    return (
      <main className="invalid-invite">
        <EmptySeatIllustration />
        <h1>这个座位已经有人了</h1>
        <p>
          邀请码用过或已过期，
          <wbr />
          让朋友再给你留一个。
        </p>
        <Button asChild size="lg">
          <Link to="/login">我有账号，去登录</Link>
        </Button>
      </main>
    )
  return (
    <div className="ambient join-page">
      <header className="hidden md:block">
        <Brand />
      </header>
      <main className="join">
        <TicketCard large code={invite.data.code} note={date(invite.data.expiresAt) + '前有效'} />
        <form className="credentials" onSubmit={(e) => register.mutate(fields(e))}>
          <Username join />
          <Password minLength={8} placeholder="至少 8 位" autoComplete="new-password" />
          <Feedback error={register.error} />
          <Button size="lg" type="submit" variant="primary" disabled={register.isPending}>
            入座
          </Button>
          <p className="text-center text-muted text-[13px]">这个账号同时用来登录 Emby 客户端</p>
        </form>
      </main>
    </div>
  )
}
export function Reset() {
  const { token } = useParams()
  const path = '/auth/reset/' + encodeURIComponent(token!)
  const check = useData<{ username: string; valid: boolean }>(path)
  const reset = useMutation({ mutationFn: (body: object) => api(path, 'POST', body) })
  const invalid = [check.error, reset.error].some(
    (e) => e instanceof HttpError && e.code === 'INVALID_RESET_TOKEN',
  )
  return (
    <main className="ambient centered">
      <section className="glass reset">
        <Brand />
        {reset.isSuccess || invalid ? (
          <>
            <h1>{reset.isSuccess ? '密码已重置' : '重置链接已失效'}</h1>
            <p className="text-muted">
              {reset.isSuccess ? '请用新密码登录。' : '请联系管理员获取新的重置链接。'}
            </p>
            <Button asChild variant="primary" size="lg">
              <Link to="/login">去登录</Link>
            </Button>
          </>
        ) : check.data ? (
          <>
            <h1>重置密码</h1>
            <p className="text-muted">为 {check.data.username} 设置新的 Emby 密码</p>
            <form className="credentials" onSubmit={(e) => reset.mutate(fields(e))}>
              <Password
                label="新密码"
                minLength={8}
                placeholder="至少 8 位"
                autoComplete="new-password"
              />
              <Feedback error={reset.error} />
              <Button type="submit" size="lg" variant="primary" disabled={reset.isPending}>
                保存新密码
              </Button>
            </form>
          </>
        ) : (
          <Pending error={check.error} retry={check.refetch} />
        )}
      </section>
    </main>
  )
}
