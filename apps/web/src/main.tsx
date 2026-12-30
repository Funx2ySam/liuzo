import { StrictMode, lazy, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import type { AuthUser, Role } from '@liuzo/shared'
import { client, useData, HttpError } from './lib/api'
import { Pending } from './components/common'
import { Join, Login, Reset } from './pages/auth'
import { UserLayout, HomePage, SearchPage, MediaPage, Profile } from './pages/user'
import './styles.css'
const Admin = lazy(() => import('./pages/admin'))
function Guard({ role }: { role: Role }) {
  const { data, error, isPending, refetch } = useData<AuthUser | null>('/auth/me')
  if (isPending) return <Pending />
  if (
    error &&
    (!(error instanceof HttpError) ||
      !['UNAUTHORIZED', 'FORBIDDEN', 'ACCOUNT_DISABLED'].includes(error.code))
  )
    return <Pending error={error} retry={refetch} />
  if (error || data?.role !== role)
    return <Navigate replace to={role === 'user' ? '/login' : '/admin/login'} />
  return <Outlet context={data} />
}
function App() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return (
    <Suspense fallback={<Pending />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/admin/login" element={<Login admin />} />
        <Route path="/join/:code" element={<Join key={pathname} />} />
        <Route path="/reset/:token" element={<Reset key={pathname} />} />
        <Route element={<Guard role="user" />}>
          <Route element={<UserLayout />}>
            <Route index element={<HomePage />} />
            <Route path="search" element={<SearchPage />} />
            <Route path="media/:type/:id" element={<MediaPage key={pathname} />} />
            <Route path="me" element={<Profile />} />
          </Route>
        </Route>
        <Route element={<Guard role="admin" />}>
          <Route path="/admin/*" element={<Admin />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
