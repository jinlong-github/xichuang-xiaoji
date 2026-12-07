CREATE TABLE access_audit (
	id text PRIMARY KEY NOT NULL,
	actor text NOT NULL,
	action text NOT NULL,
	target text NOT NULL,
	created_at bigint NOT NULL
);

CREATE TABLE access_invites (
	slot text PRIMARY KEY NOT NULL,
	token_hash text NOT NULL,
	expires_at bigint NOT NULL,
	created_by text NOT NULL,
	CONSTRAINT "member_slots" CHECK("access_invites"."slot" IN ('longlong', 'jingjing'))
);

CREATE UNIQUE INDEX access_invites_token_hash_unique ON access_invites (token_hash);
CREATE TABLE access_rate_limits (
	key text PRIMARY KEY NOT NULL,
	failures integer NOT NULL,
	window_start bigint NOT NULL
);

CREATE TABLE access_notes (
	id text PRIMARY KEY NOT NULL,
	path text NOT NULL,
	source text NOT NULL,
	fields_json text NOT NULL,
	revision text NOT NULL,
	published integer DEFAULT 0 NOT NULL,
	created_by text NOT NULL,
	updated_by text NOT NULL,
	created_at bigint NOT NULL,
	updated_at bigint NOT NULL,
	CONSTRAINT "published_boolean" CHECK("access_notes"."published" IN (0, 1))
);

CREATE INDEX access_notes_created_idx ON access_notes (created_at,id);

CREATE TABLE access_photos (
	id text PRIMARY KEY NOT NULL,
	note_id text NOT NULL,
	object_key text NOT NULL,
	path text NOT NULL,
	mime text NOT NULL,
	size integer NOT NULL,
	thumb_size integer,
	FOREIGN KEY (note_id) REFERENCES access_notes(id) ON UPDATE no action ON DELETE cascade
);

CREATE UNIQUE INDEX access_photos_object_key_unique ON access_photos (object_key);
CREATE INDEX access_photos_note_id_idx ON access_photos (note_id);
CREATE TABLE access_settings (
	key text PRIMARY KEY NOT NULL,
	value_json text NOT NULL,
	revision text NOT NULL,
	updated_by text NOT NULL,
	updated_at bigint NOT NULL
);

CREATE TABLE access_users (
	slot text PRIMARY KEY NOT NULL,
	subject text NOT NULL,
	email text NOT NULL,
	enabled integer DEFAULT 1 NOT NULL,
	created_at bigint NOT NULL,
	updated_at bigint NOT NULL,
	CONSTRAINT "three_slots" CHECK("access_users"."slot" IN ('admin', 'longlong', 'jingjing')),
	CONSTRAINT "enabled_boolean" CHECK("access_users"."enabled" IN (0, 1))
);

CREATE UNIQUE INDEX access_users_subject_unique ON access_users (subject);
CREATE TABLE access_permissions (
	slot text PRIMARY KEY NOT NULL,
	mask integer DEFAULT 63 NOT NULL,
	revision text NOT NULL,
	updated_by text NOT NULL,
	updated_at bigint NOT NULL,
	CONSTRAINT "permission_slots" CHECK("access_permissions"."slot" IN ('longlong', 'jingjing')),
	CONSTRAINT "permission_mask" CHECK(mask BETWEEN 0 AND 63)
);
