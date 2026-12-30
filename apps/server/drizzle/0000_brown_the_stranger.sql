CREATE TABLE `invites` (
	`code` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`expiresAt` integer NOT NULL,
	`createdByUserId` text,
	`usedByUserId` text,
	`usedByName` text,
	`usedAt` integer,
	`createdAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `login_attempts` (
	`key` text PRIMARY KEY NOT NULL,
	`failCount` integer DEFAULT 0 NOT NULL,
	`lockedUntil` integer,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `media_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`tmdbId` integer NOT NULL,
	`mediaType` text NOT NULL,
	`title` text NOT NULL,
	`originalTitle` text,
	`year` integer,
	`runtimeText` text,
	`overview` text DEFAULT '' NOT NULL,
	`posterUrl` text DEFAULT '' NOT NULL,
	`backdropUrl` text,
	`totalSeasons` integer,
	`requestedSeasonsJson` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`unavailableReason` text,
	`embyItemId` text,
	`notifiedAt` integer,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_identity` ON `media_requests` (`tmdbId`,`mediaType`);--> statement-breakpoint
CREATE TABLE `notification_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`requestId` text,
	`channel` text DEFAULT 'telegram' NOT NULL,
	`eventType` text NOT NULL,
	`status` text NOT NULL,
	`message` text NOT NULL,
	`error` text,
	`createdAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `password_reset_tokens` (
	`token` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`expiresAt` integer NOT NULL,
	`usedAt` integer,
	`createdAt` integer NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`scope` text NOT NULL,
	`embyAccessToken` text,
	`expiresAt` integer NOT NULL,
	`createdAt` integer NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `emby_snapshots` (
	`id` text PRIMARY KEY DEFAULT 'latest' NOT NULL,
	`movieCount` integer NOT NULL,
	`seriesCount` integer NOT NULL,
	`syncedAt` integer NOT NULL,
	`payloadJson` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`embyUserId` text NOT NULL,
	`username` text NOT NULL,
	`displayName` text NOT NULL,
	`isAdmin` integer DEFAULT false NOT NULL,
	`maxStreams` integer DEFAULT 2 NOT NULL,
	`allowedLibrariesJson` text DEFAULT '[]' NOT NULL,
	`expiresAt` integer,
	`isDisabled` integer DEFAULT false NOT NULL,
	`invitedByCode` text,
	`lastWatchedAt` integer,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`mockPasswordHash` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_embyUserId_unique` ON `users` (`embyUserId`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);--> statement-breakpoint
CREATE TABLE `media_request_votes` (
	`id` text PRIMARY KEY NOT NULL,
	`requestId` text NOT NULL,
	`userId` text NOT NULL,
	`seasonsJson` text DEFAULT '[]' NOT NULL,
	`createdAt` integer NOT NULL,
	FOREIGN KEY (`requestId`) REFERENCES `media_requests`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_vote` ON `media_request_votes` (`requestId`,`userId`);--> statement-breakpoint
CREATE TABLE `watch_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`embyItemId` text NOT NULL,
	`tmdbId` integer,
	`mediaType` text NOT NULL,
	`title` text NOT NULL,
	`posterUrl` text,
	`durationSeconds` integer NOT NULL,
	`completed` integer DEFAULT false NOT NULL,
	`watchedAt` integer NOT NULL,
	`dateKey` text NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `watch_date` ON `watch_logs` (`dateKey`);