CREATE TABLE `access_permissions` (
	`slot` text PRIMARY KEY NOT NULL,
	`mask` integer DEFAULT 63 NOT NULL,
	`revision` text NOT NULL,
	`updated_by` text NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "permission_slots" CHECK("access_permissions"."slot" IN ('longlong', 'jingjing')),
	CONSTRAINT "permission_mask" CHECK("access_permissions"."mask" >= 0 AND "access_permissions"."mask" <= 63)
);
