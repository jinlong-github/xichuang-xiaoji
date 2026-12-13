import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtemp, rm, mkdir, writeFile, readFile, readdir, cp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyBackup } from "../scripts/verify-backup.mjs";

test("restore a legacy journal and migrate a separate copy without changing private bytes",
  async t => {
    const dir = await mkdtemp(join(tmpdir(), "restore-rehearsal-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const old = join(dir, "backup");
    const copy = join(dir, "restored");
    await mkdir(join(old, "notes", "one"), { recursive: true });
    const db = new DatabaseSync(join(old, "journal.db"));
    const names = (await readdir("drizzle")).filter(x => x.endsWith(".sql")).sort();
    const sql = await Promise.all(names.map(name => readFile(join("drizzle", name), "utf8")));
    for (const migration of sql.slice(0, 2)) db.exec(migration);
    db.exec("INSERT INTO access_notes VALUES ('one','one.md','private','{}','r',0,'a','a',1,1)");
    db.exec("INSERT INTO access_photos (id,note_id,object_key,path,mime,size) " +
      "VALUES ('img','one','notes/one/img','one.png','image/png',3)");
    db.exec("INSERT INTO access_users VALUES ('admin','owner','admin@example.test',1,1,1)");
    await writeFile(join(old, "notes", "one", "img"), "abc");
    db.close();
    const before = await verifyBackup(join(old, "journal.db"), old);
    assert.equal(before.ok, true);
    await cp(old, copy, { recursive: true });
    const restored = new DatabaseSync(join(copy, "journal.db"));
    for (const migration of sql.slice(2)) restored.exec(migration);
    assert.equal(restored.prepare("SELECT subject FROM access_users").get().subject, "owner");
    assert.equal(restored.prepare("SELECT source FROM access_notes").get().source, "private");
    restored.close();
    const after = await verifyBackup(join(copy, "journal.db"), copy);
    assert.equal(after.ok, true);
    assert.equal(after.objectManifestSha256, before.objectManifestSha256);
    assert.deepEqual(after.totals, before.totals);
  });
