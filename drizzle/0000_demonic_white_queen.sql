CREATE TABLE `access_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`target` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `access_invites` (
	`slot` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_by` text NOT NULL,
	CONSTRAINT "member_slots" CHECK("access_invites"."slot" IN ('longlong', 'jingjing'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `access_invites_token_hash_unique` ON `access_invites` (`token_hash`);--> statement-breakpoint
CREATE TABLE `access_rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`failures` integer NOT NULL,
	`window_start` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `access_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`path` text NOT NULL,
	`source` text NOT NULL,
	`fields_json` text NOT NULL,
	`revision` text NOT NULL,
	`published` integer DEFAULT 0 NOT NULL,
	`created_by` text NOT NULL,
	`updated_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "published_boolean" CHECK("access_notes"."published" IN (0, 1))
);
--> statement-breakpoint
CREATE TABLE `access_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`note_id` text NOT NULL,
	`object_key` text NOT NULL,
	`path` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	FOREIGN KEY (`note_id`) REFERENCES `access_notes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `access_photos_object_key_unique` ON `access_photos` (`object_key`);--> statement-breakpoint
CREATE TABLE `access_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value_json` text NOT NULL,
	`revision` text NOT NULL,
	`updated_by` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `access_users` (
	`slot` text PRIMARY KEY NOT NULL,
	`subject` text NOT NULL,
	`email` text NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "three_slots" CHECK("access_users"."slot" IN ('admin', 'longlong', 'jingjing')),
	CONSTRAINT "enabled_boolean" CHECK("access_users"."enabled" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `access_users_subject_unique` ON `access_users` (`subject`);