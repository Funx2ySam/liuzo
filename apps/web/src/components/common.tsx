import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { cn, copy, date } from '@/lib/utils'
import { message } from '@/lib/api'
import { Button } from './ui/button'
export function Brand({ to }: { to?: string }) {
  const word = (
    <span className="brand">
      <svg
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M7 12V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v6M4 11v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5M7 14h10M7 18v2M17 18v2" />
      </svg>
      Liuzo
    </span>
  )
  return to ? <Link to={to}>{word}</Link> : word
}
export function Feedback({ error }: { error: unknown }) {
  return error ? (
    <p role="alert" className="text-coral text-sm">
      {message(error)}
    </p>
  ) : null
}
export function Pending({ error, retry }: { error?: unknown; retry?: () => void }) {
  return (
    <div className="grid place-items-center gap-4 py-20" role="status">
      {error ? (
        <>
          <Feedback error={error} />
          {retry && <Button onClick={retry}>重试</Button>}
        </>
      ) : (
        <LoaderCircle aria-label="加载中" className="animate-spin text-amber" />
      )}
    </div>
  )
}
export function CopyButton({
  text,
  label = '复制',
  done = '已复制',
  glass = false,
}: {
  text: string
  label?: string
  done?: string
  glass?: boolean
}) {
  const [status, set] = useState('')
  useEffect(() => {
    if (status) {
      const t = setTimeout(() => set(''), 2300)
      return () => clearTimeout(t)
    }
  }, [status])
  return (
    <Button
      size="sm"
      variant={glass ? 'secondary' : 'ghost'}
      aria-live="polite"
      onClick={async () => set((await copy(text)) ? done : '复制失败')}
    >
      {status || label}
    </Button>
  )
}
export function Picture({
  src,
  className,
  alt = '',
  fallback,
}: {
  src?: string | null
  className?: string
  alt?: string
  fallback?: string | null
}) {
  const [broken, setBroken] = useState<string[]>([])
  const value = [src, fallback].find((url) => url && !broken.includes(url))
  return value ? (
    <img className={className} src={value} alt={alt} onError={() => setBroken([...broken, value])} />
  ) : (
    <div className={cn('picture-placeholder', className)}>{alt}</div>
  )
}
export function TicketCard({
  code,
  active = true,
  note,
  children,
  large = false,
}: {
  code: string
  active?: boolean
  note: string
  children?: ReactNode
  large?: boolean
}) {
  return (
    <article className={cn('ticket', active && 'gold', large && 'admission')}>
      <div>
        {large ? (
          <>
            <Brand />
            <h1>
              朋友给你
              <br />
              留了个座
            </h1>
          </>
        ) : (
          <>
            <strong>{code}</strong>
            <p>{note}</p>
          </>
        )}
      </div>
      <footer>
        {large ? (
          <>
            <strong>{code}</strong>
            <span>{note}</span>
          </>
        ) : (
          children
        )}
      </footer>
    </article>
  )
}
export function Validity({ at }: { at: number | null }) {
  return <span>{at ? '座位有效期至 ' + date(at) : '座位长期有效'}</span>
}
