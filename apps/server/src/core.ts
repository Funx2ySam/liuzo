import type { ErrorCode, User } from '@liuzo/shared'
import type { UserRow } from './db/schema.js'
export const DAY = 86400000
export function dateKey(ms: number) {
  const d = new Date(ms)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export function publicUser(u: UserRow): User {
  const {
    id,
    username,
    displayName,
    isAdmin,
    maxStreams,
    expiresAt,
    isDisabled,
    lastWatchedAt,
    allowedLibrariesJson: allowedLibraries,
  } = u
  return {
    id,
    username,
    displayName,
    isAdmin,
    maxStreams,
    expiresAt,
    isDisabled,
    lastWatchedAt,
    allowedLibraries,
  }
}
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode,
    message: string,
  ) {
    super(message)
  }
}
export function missing(): never {
  throw new ApiError(404, 'NOT_FOUND', '未找到该记录')
}
export function conflict(): never {
  throw new ApiError(409, 'CONFLICT', '状态已变更，请刷新后再试')
}
export function invalid(): never {
  throw new ApiError(400, 'VALIDATION_ERROR', '参数无效')
}
export function offline(): never {
  throw new ApiError(503, 'EMBY_OFFLINE', '无法连接 Emby')
}
export function denied(u: UserRow) {
  return u.isDisabled || (u.expiresAt !== null && u.expiresAt <= Date.now())
}
export function createQueue() {
  let tail = Promise.resolve()
  return function enqueue<T>(work: () => Promise<T>) {
    const result = tail.then(work)
    tail = result.then(
      () => {},
      () => {},
    )
    return result
  }
}
