import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { verifyBackup } from "../scripts/verify-backup.mjs";

const script = fileURLToPath(new URL("../scripts/verify-backup.mjs", import.meta.url));
const migrations = new URL("../drizzle/", import.meta.url);
const originalKey = "notes/sample/photo";
const thumbKey = originalKey + ".thumb.webp";

async function setup(t, current) {
  const root = await mkdtemp(join(tmpdir(), "xichuang-check-backup-"));
  const dbPath = join(root, "restored.sqlite");
  const db = new DatabaseSync(dbPath);
  t.after(async () => {
    db.close();
    await rm(root, { recursive: true, force: true });
  });
  const files = (await readdir(migrations)).filter(name => name.endsWith(".sql")).sort();
  for (const name of current ? files : files.slice(0, 2)) {
    db.exec(await readFile(new URL(name, migrations), "utf8"));
  }
  db.prepare("INSERT INTO access_notes VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run("sample", "private-note.md", "never-print-this", "{}", "rev", 0, "member", "member", 1, 1);
  db.prepare("INSERT INTO access_photos (id,note_id,object_key,path,mime,size) VALUES (?,?,?,?,?,?)")
    .run("photo", "sample", originalKey, "photos/private.png", "image/png", 3);
  const objects = join(root, "objects");
  await mkdir(join(objects, "notes", "sample"), { recursive: true });
  await writeFile(join(objects, originalKey), "123");
  if (current) {
    db.exec("UPDATE access_photos SET thumb_size=2");
    await writeFile(join(objects, thumbKey), "45");
  }
  return { root, dbPath, db, objects,
    cli: (...args) => spawnSync(process.execPath, [script, dbPath, objects, ...args], { encoding: "utf8" }),
  };
}

test("checks a restored legacy database and original bytes without writing or disclosing content", async t => {
  const { cli, dbPath } = await setup(t, false);
  const bytes = await readFile(dbPath);
  const result = cli();
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /never-print-this|private\.png|notes\/sample/);
  const report = JSON.parse(result.stdout);
  assert.equal(report.totals.access_photos, 1);
  assert.deepEqual(report.objects, { verified: 1, missing: 0, wrongSize: 0, invalid: 0, unreadable: 0 });
  assert.match(report.objectManifestSha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(await readFile(dbPath), bytes);
});

test("blocks missing thumbnails, truncated originals, and same-length changes compared with a trusted digest", async t => {
  const { cli, dbPath, objects } = await setup(t, true);
  const healthy = await verifyBackup(dbPath, objects);
  assert.equal(healthy.objects.verified, 2);
  assert.equal(cli(healthy.objectManifestSha256).status, 0);
  await writeFile(join(objects, originalKey), "456");
  const changed = cli(healthy.objectManifestSha256);
  assert.equal(changed.status, 1);
  assert.equal(JSON.parse(changed.stdout).matchesExpectedObjects, false);
  await rm(join(objects, thumbKey));
  await writeFile(join(objects, originalKey), "1");
  const failed = cli();
  assert.equal(failed.status, 1);
  assert.deepEqual(JSON.parse(failed.stdout).objects,
    { verified: 0, missing: 1, wrongSize: 1, invalid: 0, unreadable: 0 });
});

test("rejects traversal, symlinks out of the backup, and incomplete SQLite copies", async t => {
  const { cli, root, db, objects } = await setup(t, false);
  db.prepare("UPDATE access_photos SET object_key=?").run("notes/../../private");
  assert.equal(JSON.parse(cli().stdout).objects.invalid, 1);
  db.prepare("UPDATE access_photos SET object_key=?").run(originalKey);
  await writeFile(join(root, "private"), "123");
  await rm(join(objects, originalKey));
  await symlink(join(root, "private"), join(objects, originalKey));
  assert.equal(JSON.parse(cli().stdout).objects.invalid, 1);
  db.exec("DROP TABLE access_invites");
  assert.equal(cli().status, 2);
});
