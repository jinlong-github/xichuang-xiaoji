import { readFile, writeFile, copyFile } from "node:fs/promises";
import { resolve } from "node:path";
import { buildWeb } from "./build-web.mjs";
import { productionEntry } from "./production-entry.mjs";

export async function buildTencentEntry(output) {
  await buildWeb(output);
  const entry = resolve(output, "index.html");
  await writeFile(entry, productionEntry(await readFile(entry, "utf8")));
  await copyFile(new URL("../demo/game-link.js", import.meta.url),
    resolve(output, "game-link.js"));
}
