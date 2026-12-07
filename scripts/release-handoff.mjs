import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";

const output = resolve(process.argv[2]);
for (const file of (await readdir(output, { withFileTypes: true })).filter(entry => entry.isFile())) {
  const name = file.name;
  if (!/^(?:[\w.-]+)$/.test(name)) throw Error("Unexpected release path");
  const bytes = await readFile(resolve(output, name));
  const sha = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
  console.log("RELEASE_FILE", name, bytes.length, sha);
  const data = bytes.toString("base64");
  for (let i = 0; i < data.length; i += 4096) {
    console.log("RELEASE_CHUNK", name, i, data.slice(i, i + 4096));
  }
}
