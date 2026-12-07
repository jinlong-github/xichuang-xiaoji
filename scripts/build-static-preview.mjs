import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { buildWeb } from "./build-web.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

export function staticEntry(html, source) {
  const marker = '  data-dev-preview="true">';
  if (!/^[0-9a-f]{40}$/.test(source) || !html.includes(marker)) {
    throw new Error("Expected a development preview page and a full source commit SHA.");
  }
  return html.replace(marker, '  data-dev-preview="true" data-static-preview="true">')
    .replace('  <meta name="referrer" content="no-referrer">', [
      '  <meta name="referrer" content="no-referrer">',
      '  <meta name="robots" content="noindex, nofollow">',
      '  <meta http-equiv="Content-Security-Policy" ' +
        'content="connect-src \'none\'; object-src \'none\';">',
      '  <meta name="preview-source" content="' + source + '">'
    ].join("\n"));
}

export async function buildStaticPreview(destination, source) {
  const output = resolve(destination);
  if (output === resolve(root) || output.startsWith(resolve(root, "demo") + sep)) {
    throw new Error("Choose a separate empty output directory.");
  }
  await mkdir(output, { recursive: true });
  if ((await readdir(output)).length) throw new Error("Output directory must be empty.");
  await buildWeb(output);
  const index = resolve(output, "index.html");
  await writeFile(index, staticEntry(await readFile(index, "utf8"), source));
  await writeFile(resolve(output, ".nojekyll"), "");
  await writeFile(resolve(output, "robots.txt"), "User-agent: *\nDisallow: /\n");
  await writeFile(resolve(output, "version.json"), JSON.stringify({
    source, mode: "static-development-preview", storage: "browser-only"
  }, null, 2) + "\n");
  return output;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error("Usage: node scripts/build-static-preview.mjs <empty-dir>");
  const source = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  const output = await buildStaticPreview(process.argv[2], source);
  console.log("Prepared static development preview:", output);
}
