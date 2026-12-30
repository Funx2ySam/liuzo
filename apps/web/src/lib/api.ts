import { QueryClient, useQuery, useMutation } from '@tanstack/react-query'
import type { ApiError, AuthUser, ErrorCode } from '@liuzo/shared'

export const client = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 15000 } },
})
export class HttpError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
  ) {
    super(message)
  }
}
export async function api<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    signal,
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  if (!response.ok) {
    const data: ApiError | null = await response.json().catch(() => null)
    const error = data?.error ?? { code: 'INTERNAL_ERROR', message: '服务暂时不可用，请稍后再试' }
    if (
      error.code === 'UNAUTHORIZED' ||
      error.code === 'FORBIDDEN' ||
      (error.code === 'ACCOUNT_DISABLED' && !path.includes('login'))
    )
      client.setQueryData(['/auth/me'], null)
    throw new HttpError(error.code, error.message)
  }
  return response.json()
}
export const useData = <T>(path: string, interval?: number) =>
  useQuery({
    queryKey: [path],
    queryFn: ({ signal }) => api<T>(path, 'GET', undefined, signal),
    refetchInterval: interval,
  })
export const refresh = (...paths: string[]) =>
  Promise.all(paths.map((path) => client.invalidateQueries({ queryKey: [path] })))
export function signIn(user: AuthUser) {
  client.clear()
  client.setQueryData(['/auth/me'], user)
}
export function useLogout() {
  return useMutation({
    mutationFn: () => api('/auth/logout', 'POST'),
    onSuccess: () => {
      client.clear()
      client.setQueryData(['/auth/me'], null)
    },
  })
}
export const message = (e: unknown) => (e instanceof HttpError ? e.message : '连接失败，请稍后再试')
