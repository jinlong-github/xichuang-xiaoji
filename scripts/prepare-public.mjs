import { mkdir, readdir, readFile, writeFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { buildWeb } from "./build-web.mjs";
import { productionEntry } from "./production-entry.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const publicPath = resolve(root, "public");
await mkdir(publicPath, { recursive: true });
for (const file of await readdir(publicPath)) {
  await rm(resolve(publicPath, file), { recursive: true, force: true });
}
await buildWeb(publicPath);
await mkdir(resolve(root, ".generated"), { recursive: true });
const entry = resolve(publicPath, "index.html");
await writeFile(resolve(root, ".generated/site.html"), productionEntry(await readFile(entry, "utf8")));
await rm(entry);
console.log("Prepared bundled public website; account data stays outside public assets");
