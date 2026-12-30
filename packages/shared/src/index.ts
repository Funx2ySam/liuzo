import { z } from 'zod'

export const role = z.enum(['user', 'admin'])
export const mediaType = z.enum(['movie', 'tv'])
export const mediaStatus = z.enum(['in', 'pending', 'finding', 'none', 'missing'])
export const requestStatus = z.enum(['pending', 'finding', 'fulfilled', 'unavailable'])
export const inviteStatus = z.enum(['active', 'used', 'expired', 'revoked'])
export const notificationEvent = z.enum(['request_created', 'request_fulfilled', 'request_unavailable'])
export const deliveryStatus = z.enum(['sent', 'failed', 'skipped'])
export const errorCode = z.enum([
  'INVALID_CREDENTIALS',
  'LOCKED',
  'ACCOUNT_DISABLED',
  'NOT_ADMIN',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'INVALID_INVITE',
  'INVALID_RESET_TOKEN',
  'USERNAME_TAKEN',
  'CONFLICT',
  'EMBY_OFFLINE',
  'TMDB_UNAVAILABLE',
  'INTERNAL_ERROR',
])
export const ERROR_CODES = errorCode.enum
export type ErrorCode = z.infer<typeof errorCode>
export interface ApiError {
  error: { code: ErrorCode; message: string }
}
export type Role = z.infer<typeof role>
export type MediaType = z.infer<typeof mediaType>
export type MediaStatus = z.infer<typeof mediaStatus>
export type RequestStatus = z.infer<typeof requestStatus>
export type InviteStatus = z.infer<typeof inviteStatus>
export type NotificationEvent = z.infer<typeof notificationEvent>

const password = z.string().min(8).max(512)
const secret = z.string().min(1).max(512)
export const loginSchema = z.strictObject({
  username: z.string().trim().min(1).max(100),
  password: secret,
})
export const registerSchema = loginSchema.extend({ password })
export const resetSchema = z.strictObject({ password })
export const changePasswordSchema = z.strictObject({ currentPassword: secret, newPassword: password })
export const policySchema = z
  .strictObject({
    allowedLibraries: z.array(z.string().trim().min(1).max(200)).max(500).optional(),
    maxStreams: z.int().min(1).max(3).optional(),
    expireOption: z.enum(['forever', '30d', '90d', '1y']).optional(),
    isDisabled: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0)
export const requestSchema = z.strictObject({
  mediaType,
  tmdbId: z.int().positive(),
  seasons: z.array(z.int().positive()).min(1).max(500).optional(),
})
export const mediaParams = requestSchema
  .omit({ seasons: true })
  .extend({ tmdbId: z.coerce.number().int().positive() })
export const searchSchema = z.object({ q: z.string().trim().max(200).default('') })
export const transitionSchema = z.strictObject({
  action: z.enum(['start_finding', 'mark_fulfilled', 'mark_unavailable']),
  reason: z.string().trim().min(1).max(200).optional(),
})
export type RequestInput = z.infer<typeof requestSchema>
export type PolicyInput = z.infer<typeof policySchema>
export type LoginInput = z.infer<typeof loginSchema>
export type TransitionInput = z.infer<typeof transitionSchema>
export interface Media {
  tmdbId: number
  mediaType: MediaType
  title: string
  originalTitle: string | null
  year: number | null
  runtimeText: string | null
  overview: string
  posterUrl: string
  backdropUrl: string | null
  totalSeasons: number | null
}
export interface MediaDetail extends Media {
  status: MediaStatus
  requestId: string | null
  voteCount: number
  hasVoted: boolean
  requestedSeasons: number[]
  mySeasons: number[]
  unavailableReason: string | null
  embyUrl: string | null
}
export interface User {
  id: string
  username: string
  displayName: string
  isAdmin: boolean
  maxStreams: number
  allowedLibraries: string[]
  expiresAt: number | null
  isDisabled: boolean
  lastWatchedAt: number | null
}
export interface AuthUser extends User {
  role: Role
  embyPublicUrl: string
}
export interface Invite {
  code: string
  status: InviteStatus
  expiresAt: number
  usedByName: string | null
  usedAt?: number | null
  createdAt: number
}
export interface Home {
  hero: MediaDetail | null
  myRequests: MediaDetail[]
  recentAdded: MediaDetail[]
}
export interface RequestCard extends Media {
  id: string
  status: RequestStatus
  requesters: string[]
  requestedSeasons: number[]
  unavailableReason: string | null
  createdAt: number
  updatedAt: number
}
export type Board = Record<'pending' | 'finding' | 'done', RequestCard[]>
export type InviteValidation =
  | { status: 'valid'; code: string; expiresAt: number }
  | { status: 'used' | 'expired' | 'revoked' | 'not_found' }
export interface Registration {
  user: AuthUser
  embyPublicUrl: string
  downloadUrl: string
}
export interface ResetLink {
  resetUrl: string
  token: string
  expiresAt: number
}
export interface UserProfile {
  user: User
  embyPublicUrl: string
  stats: { hours30d: number; completedCount30d: number }
  recentlyWatched: {
    tmdbId: number | null
    mediaType: MediaType
    embyItemId: string
    title: string
    posterUrl: string | null
    durationSeconds: number
    watchedAt: number
    completed: boolean
  }[]
}
export interface AdminUsers {
  invites: Invite[]
  users: (User & { hours7d: number; isWatching: boolean })[]
  availableLibraries: string[]
  embyStatus: EmbyStatus
}
export interface AdminTasks {
  groups: { category: Task['category']; tasks: Task[] }[]
  embyStatus: EmbyStatus
}
export type DeliveryStatus = z.infer<typeof deliveryStatus>
export type RegisterInput = z.infer<typeof registerSchema>
export type PasswordChange = z.infer<typeof changePasswordSchema>
export interface EmbyStatus {
  connected: boolean
  lastSyncedAt: number | null
  source: 'mock' | 'emby' | 'snapshot'
}
export interface Playing {
  posterUrl: string | null
  backdropUrl: string | null
  id: string
  embyUserId: string
  username: string
  deviceName: string
  title: string
  embyItemId: string
  tmdbId: number | null
  mediaType: MediaType
  progress: number
  remainingMinutes: number
  isTranscoding: boolean
  paused: boolean
}
export interface Task {
  id: string
  category: '媒体库' | '维护'
  name: string
  state: string
  progress: number | null
  lastRunAt: number | null
  durationSeconds: number | null
  result: string | null
  error: string | null
}
export interface Overview {
  embyStatus: EmbyStatus
  metrics: { movieCount: number; seriesCount: number; hours7d: number; pendingRequests: number }
  nowPlaying: { lead: Playing | null; others: Playing[] }
  dailyHours30d: { date: string; label: string; tick: string; hours: number }[]
  hot7d: { title: string; posterUrl: string | null; hours: number; views: number }[]
  friends7d: { userId: string; name: string; hours: number; lastWatchedAt: number | null }[]
}
