import test from "node:test";
import assert from "node:assert/strict";
import { backup } from "node:sqlite";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { call, claim, fixture, member, people, request, png } from "./access-fixtures.mjs";
import { createMarkdown } from "../demo/markdown.js";
import { handleApi } from "../server/router.js";

const folder = new URL("../drizzle/", import.meta.url);
const hash = value => createHash("sha256").update(Buffer.from(value)).digest("hex");
const legacy = { name: "上线验收纪念日", month: 2, day: 12 };
const objectKey = "notes/legacy-note/legacy-photo";
const photoPath = "/api/photos/legacy-photo";

async function seedOriginal(env, migrations) {
  const db = env.DB.database;
  for (const sql of migrations) db.exec(await readFile(new URL(sql, folder), "utf8"));
  assert.equal((await claim(env)).status, 200);
  await member(env, "longlong");
  await member(env, "jingjing");
  db.prepare("INSERT INTO access_settings VALUES (?,?,?,?,?)")
    .run("anniversary", JSON.stringify(legacy), "old-revision", people.admin.id, 1000);
  const source = createMarkdown({ title: "保留照片的小记", date: "2020-02-12",
    body: "![回忆](photos/legacy.png)" });
  db.prepare("INSERT INTO access_notes VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run("legacy-note", "legacy.md", source, "{}", "note-revision", 0,
      people.longlong.id, people.longlong.id, 1000, 1000);
  const image = new Uint8Array(await png().arrayBuffer());
  db.prepare("INSERT INTO access_photos VALUES (?,?,?,?,?,?)")
    .run("legacy-photo", "legacy-note", objectKey, "photos/legacy.png", "image/png", image.length);
  await env.BUCKET.put(objectKey, image);
  return hash(image);
}

async function auditRestored(env, expected) {
  for (const user of ["longlong", "jingjing"]) {
    const album = await call(env, "/api/notes", { user });
    assert.equal(album.status, 200);
    assert.deepEqual(album.body.notes.map(n => n.id), ["legacy-note"]);
    assert.equal(album.body.notes[0].assets[0].url, photoPath);
    const photos = await handleApi(request(photoPath, { user }), env);
    assert.equal(photos.status, 200);
    assert.equal(hash(await photos.arrayBuffer()), expected);
    const dates = await call(env, "/api/room/dates", { user });
    assert.deepEqual(dates.body.dates.items, [{ ...legacy, id: "legacy-anniversary",
      kind: "anniversary", repeat: "annual" }]);
  }
  assert.deepEqual((await call(env, "/api/notes")).body.notes, []);
  assert.equal((await handleApi(request(photoPath), env)).status, 404);
}

test("copy legacy database and private photo backup, migrate the copy and read with two members",
  async () => {
    const root = await mkdtemp(join(tmpdir(), "xichuang-restore-"));
    const original = fixture({ initialize: false });
    let restored;
    try {
      const allSql = (await readdir(folder)).filter(file => file.endsWith(".sql")).sort();
      const legacySql = allSql.filter(file => /^000[01]_/.test(file));
      const currentSql = allSql.filter(file => !legacySql.includes(file));
      assert.equal(legacySql.length, 2);
      const originalHash = await seedOriginal(original, legacySql);
      const file = join(root, "restored.sqlite");
      const photoFile = join(root, "backup-photo.png");
      await backup(original.DB.database, file);
      await writeFile(photoFile, original.objects.get(objectKey));
      restored = fixture({ file, initialize: false });
      for (const sql of currentSql) restored.DB.database.exec(
        await readFile(new URL(sql, folder), "utf8"));
      await restored.BUCKET.put(objectKey, await readFile(photoFile));
      await auditRestored(restored, originalHash);
      assert.equal(original.DB.database.prepare(
        "SELECT count(*) AS total FROM access_settings WHERE key='room.dates'"
      ).get().total, 0);
      assert.equal(hash(original.objects.get(objectKey)), originalHash);
    } finally {
      restored?.DB.database.close();
      original.DB.database.close();
      await rm(root, { recursive: true, force: true });
    }
  });
