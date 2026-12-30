import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
export const cn = (...args: ClassValue[]) => twMerge(clsx(args))
export const date = (at: number) => {
  const d = new Date(at)
  return d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日'
}
export const time = (at: number) => {
  const local = new Date(at)
  return [local.getHours(), local.getMinutes()].map((v) => String(v).padStart(2, '0')).join(':')
}
export function daysAgo(at: number) {
  const day = (ms: number) => new Date(ms).setHours(0, 0, 0, 0)
  return Math.round((day(Date.now()) - day(at)) / 86400000)
}
export const when = (at: number | null) => (at ? (['今天', '昨天'][daysAgo(at)] ?? date(at)) : '没看')
export const expiration = (at: number | null) => (at ? date(at) : '长期')
export const initial = (name: string) =>
  name.startsWith('小') ? name.slice(1, 2) || '小' : Array.from(name)[0]?.toUpperCase()
export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const el = document.createElement('textarea')
    el.value = text
    el.style.cssText = 'position:fixed;opacity:0;left:0;top:0'
    const focus = document.activeElement
    ;(document.querySelector('[role=dialog]') ?? document.body).append(el)
    try {
      el.select()
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      el.remove()
      if (focus instanceof HTMLElement) focus.focus()
    }
  }
}
