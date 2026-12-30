import { sqliteTable, integer, text, uniqueIndex, index } from 'drizzle-orm/sqlite-core'
import {
  role,
  inviteStatus,
  requestStatus,
  mediaType,
  deliveryStatus,
  notificationEvent,
} from '@liuzo/shared'
import { randomUUID } from 'node:crypto'

const choices = <T extends string>(items: T[]): [T, ...T[]] => [items[0], ...items.slice(1)]
const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => randomUUID())
const flag = () => integer({ mode: 'boolean' }).notNull().default(false)
const createdAt = () => integer().notNull().$defaultFn(Date.now)
const list = <T>() => text({ mode: 'json' }).$type<T[]>().notNull().default([])
export const users = sqliteTable('users', {
  id: id(),
  embyUserId: text().notNull().unique(),
  username: text().notNull().unique(),
  displayName: text().notNull(),
  isAdmin: flag(),
  maxStreams: integer().notNull().default(2),
  allowedLibrariesJson: list<string>(),
  expiresAt: integer(),
  isDisabled: flag(),
  invitedByCode: text(),
  lastWatchedAt: integer(),
  createdAt: createdAt(),
  updatedAt: createdAt(),
  // Only the local mock identity provider writes this field.
  mockPasswordHash: text(),
})
const userId = () =>
  text()
    .notNull()
    .references(() => users.id)
export const sessions = sqliteTable('sessions', {
  id: text().primaryKey(),
  userId: userId(),
  scope: text({ enum: choices(role.options) }).notNull(),
  embyAccessToken: text(),
  expiresAt: integer().notNull(),
  createdAt: createdAt(),
})
export const loginAttempts = sqliteTable('login_attempts', {
  key: text().primaryKey(),
  failCount: integer().notNull().default(0),
  lockedUntil: integer(),
  updatedAt: createdAt(),
})
export const invites = sqliteTable('invites', {
  code: text().primaryKey(),
  status: text({ enum: choices(inviteStatus.options) })
    .notNull()
    .default('active'),
  expiresAt: integer().notNull(),
  createdByUserId: text(),
  usedByUserId: text(),
  usedByName: text(),
  usedAt: integer(),
  createdAt: createdAt(),
})
export const passwordResetTokens = sqliteTable('password_reset_tokens', {
  token: text().primaryKey(),
  userId: userId(),
  expiresAt: integer().notNull(),
  usedAt: integer(),
  createdAt: createdAt(),
})
export const mediaRequests = sqliteTable(
  'media_requests',
  {
    id: id(),
    tmdbId: integer().notNull(),
    mediaType: text({ enum: choices(mediaType.options) }).notNull(),
    title: text().notNull(),
    originalTitle: text(),
    year: integer(),
    runtimeText: text(),
    overview: text().notNull().default(''),
    posterUrl: text().notNull().default(''),
    backdropUrl: text(),
    totalSeasons: integer(),
    requestedSeasonsJson: list<number>(),
    status: text({ enum: choices(requestStatus.options) })
      .notNull()
      .default('pending'),
    unavailableReason: text(),
    embyItemId: text(),
    notifiedAt: integer(),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (t) => [uniqueIndex('media_identity').on(t.tmdbId, t.mediaType)],
)
export const votes = sqliteTable(
  'media_request_votes',
  {
    id: id(),
    requestId: text()
      .notNull()
      .references(() => mediaRequests.id, { onDelete: 'cascade' }),
    userId: userId(),
    seasonsJson: list<number>(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('one_vote').on(t.requestId, t.userId)],
)
export const watchLogs = sqliteTable(
  'watch_logs',
  {
    id: id(),
    userId: userId(),
    embyItemId: text().notNull(),
    tmdbId: integer(),
    mediaType: text({ enum: choices(mediaType.options) }).notNull(),
    title: text().notNull(),
    posterUrl: text(),
    durationSeconds: integer().notNull(),
    completed: flag(),
    watchedAt: integer().notNull(),
    dateKey: text().notNull(),
  },
  (t) => [index('watch_date').on(t.dateKey)],
)
export const snapshots = sqliteTable('emby_snapshots', {
  id: text().primaryKey().default('latest'),
  movieCount: integer().notNull(),
  seriesCount: integer().notNull(),
  syncedAt: integer().notNull(),
  payloadJson: text().notNull(),
})
export const notificationLogs = sqliteTable('notification_logs', {
  id: id(),
  requestId: text(),
  channel: text({ enum: ['telegram'] })
    .notNull()
    .default('telegram'),
  eventType: text({ enum: choices(notificationEvent.options) }).notNull(),
  status: text({ enum: choices(deliveryStatus.options) }).notNull(),
  message: text().notNull(),
  error: text(),
  createdAt: createdAt(),
})
export type UserRow = typeof users.$inferSelect
export type RequestRow = typeof mediaRequests.$inferSelect
