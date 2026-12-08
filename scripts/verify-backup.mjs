import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, realpath } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";

const requiredTables = [
  "access_audit", "access_invites", "access_notes", "access_permissions",
  "access_photos", "access_rate_limits", "access_settings", "access_users",
];

function readSnapshot(dbPath) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    db.exec("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;");
    const names = new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(row => row.name));
    if (requiredTables.some(name => !names.has(name))) throw new Error("incomplete schema");
    if (db.prepare("PRAGMA quick_check").all().some(row => row.quick_check !== "ok") ||
        db.prepare("PRAGMA foreign_key_check").get()) throw new Error("inconsistent database");
    const totals = Object.fromEntries(requiredTables.map(table => [
      table, db.prepare(`SELECT count(*) AS total FROM ${table}`).get().total,
    ]));
    // Object keys and sizes are enough; do not query the note text, photos, or identities into reports.
    const hasThumbnails = db.prepare("PRAGMA table_info(access_photos)").all().some(row => row.name === "thumb_size");
    const photos = db.prepare(`SELECT object_key, size, ${hasThumbnails ? "thumb_size" : "NULL AS thumb_size"}
      FROM access_photos ORDER BY object_key`).all();
    return { totals, photos };
  } finally {
    db.close();
  }
}

async function objectDigest(root, key, size) {
  if (typeof key !== "string" || /[\\\u0000-\u001f]/u.test(key) || key.includes(":") || !key.startsWith("notes/") ||
      key.split("/").some(part => !part || part === "." || part === "..") ||
      !Number.isSafeInteger(size) || size <= 0) return { status: "invalid" };
  const path = join(root, ...key.split("/"));
  try {
    if (await realpath(path) !== path) return { status: "invalid" };
    const stat = await lstat(path);
    if (!stat.isFile()) return { status: "invalid" };
    if (stat.size !== size) return { status: "wrongSize" };
    const hash = createHash("sha256");
    let readBytes = 0;
    for await (const chunk of createReadStream(path)) {
      readBytes += chunk.length;
      hash.update(chunk);
    }
    if (readBytes !== size) return { status: "wrongSize" };
    return { status: "verified", digest: hash.digest("hex") };
  } catch (error) {
    return { status: error.code === "ENOENT" || error.code === "ENOTDIR" ? "missing" : "unreadable" };
  }
}

export async function verifyBackup(dbPath, objectDirectory) {
  const root = await realpath(resolve(objectDirectory));
  if (!(await lstat(root)).isDirectory()) throw new Error("not an object directory");
  const { totals, photos } = readSnapshot(resolve(dbPath));
  const objects = { verified: 0, missing: 0, wrongSize: 0, invalid: 0, unreadable: 0 };
  const manifest = createHash("sha256");
  const seen = new Set();
  for (const photo of photos) {
    const references = [[photo.object_key, photo.size]];
    if (photo.thumb_size != null) references.push([`${photo.object_key}.thumb.webp`, photo.thumb_size]);
    for (const [key, size] of references) {
      const result = seen.has(key) ? { status: "invalid" } : await objectDigest(root, key, size);
      seen.add(key);
      objects[result.status]++;
      if (result.digest) manifest.update(JSON.stringify([key, size, result.digest]) + "\n");
    }
  }
  const ok = Object.entries(objects).every(([key, total]) => key === "verified" || total === 0);
  return { ok, totals, objects, objectManifestSha256: ok ? manifest.digest("hex") : null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (![4, 5].includes(process.argv.length) || (process.argv[4] && !/^[a-f0-9]{64}$/.test(process.argv[4]))) {
      console.error("Usage: node scripts/verify-backup.mjs <restored.sqlite> <object-root> [expected-object-sha256]");
      process.exitCode = 2;
    } else {
      const report = await verifyBackup(process.argv[2], process.argv[3]);
      if (process.argv[4]) {
        report.matchesExpectedObjects = report.objectManifestSha256 === process.argv[4];
        report.ok &&= report.matchesExpectedObjects;
      }
      console.log(JSON.stringify(report, null, 2));
      if (!report.ok) process.exitCode = 1;
    }
  } catch {
    console.error("Backup check could not complete: check that the database is a readable, complete SQLite copy and the object directory exists.");
    process.exitCode = 2;
  }
}
