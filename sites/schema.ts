import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("access_users", {
  slot: text("slot").primaryKey(),
  subject: text("subject").notNull().unique(),
  email: text("email").notNull(),
  enabled: integer("enabled").notNull().default(1),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull()
}, table => [
  check("three_slots", sql`${table.slot} IN ('admin', 'longlong', 'jingjing')`),
  check("enabled_boolean", sql`${table.enabled} IN (0, 1)`)
]);

export const permissions = sqliteTable("access_permissions", {
  slot: text("slot").primaryKey(),
  mask: integer("mask").notNull().default(63),
  revision: text("revision").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: integer("updated_at").notNull()
}, table => [
  check("permission_slots", sql`${table.slot} IN ('longlong', 'jingjing')`),
  check("permission_mask", sql`${table.mask} >= 0 AND ${table.mask} <= 63`)
]);

export const invites = sqliteTable("access_invites", {
  slot: text("slot").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: integer("expires_at").notNull(),
  createdBy: text("created_by").notNull()
}, table => [check("member_slots", sql`${table.slot} IN ('longlong', 'jingjing')`)]);

export const limits = sqliteTable("access_rate_limits", {
  key: text("key").primaryKey(),
  failures: integer("failures").notNull(),
  windowStart: integer("window_start").notNull()
});

export const notes = sqliteTable("access_notes", {
  id: text("id").primaryKey(),
  path: text("path").notNull(),
  source: text("source").notNull(),
  fieldsJson: text("fields_json").notNull(),
  revision: text("revision").notNull(),
  published: integer("published").notNull().default(0),
  createdBy: text("created_by").notNull(),
  updatedBy: text("updated_by").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull()
}, table => [
  check("published_boolean", sql`${table.published} IN (0, 1)`),
  index("access_notes_created_idx").on(table.createdAt, table.id)
]);

export const photos = sqliteTable("access_photos", {
  id: text("id").primaryKey(),
  noteId: text("note_id").notNull().references(() => notes.id, { onDelete: "cascade" }),
  objectKey: text("object_key").notNull().unique(),
  path: text("path").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  thumbSize: integer("thumb_size")
}, table => [index("access_photos_note_id_idx").on(table.noteId)]);

export const settings = sqliteTable("access_settings", {
  key: text("key").primaryKey(),
  valueJson: text("value_json").notNull(),
  revision: text("revision").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: integer("updated_at").notNull()
});

export const audit = sqliteTable("access_audit", {
  id: text("id").primaryKey(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  target: text("target").notNull(),
  createdAt: integer("created_at").notNull()
});
