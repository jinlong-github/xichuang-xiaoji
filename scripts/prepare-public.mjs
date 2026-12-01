import { cp, mkdir, readdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const publicPath = resolve(root, "public");
await mkdir(publicPath, { recursive: true });
for (const file of await readdir(publicPath)) {
  await rm(resolve(publicPath, file), { recursive: true, force: true });
}
for (const file of await readdir(resolve(root, "demo"))) {
  if (file === "index.html") continue;
  await cp(resolve(root, "demo", file), resolve(publicPath, file), { recursive: true });
}
console.log("Prepared website assets; server and account data stay outside public assets");
