import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { build, transform } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const demo = resolve(root, "demo");
const features = new Map([
  ["entrance.css", "entrance"],
  ["games.css", "game"], ["gomoku.css", "game"], ["junqi.css", "junqi"],
  ["activities.css", "photo"], ["arcade.css", "arcade"]
]);

async function hashedFile(output, name, extension, content) {
  const hash = createHash("sha256").update(content).digest("hex").slice(0, 16);
  const file = name + "-" + hash + "." + extension;
  await writeFile(resolve(output, file), content);
  return file;
}

async function bundleScripts(output) {
  const result = await build({
    absWorkingDir: root,
    entryPoints: { site: "demo/app.js" },
    outdir: output,
    entryNames: "[name]-[hash]",
    chunkNames: "chunk-[hash]",
    bundle: true, splitting: true, format: "esm", target: "es2022",
    charset: "utf8", minify: true, legalComments: "eof", metafile: true, write: false
  });
  await Promise.all(result.outputFiles.map(file => writeFile(file.path, file.contents)));
  const entry = Object.entries(result.metafile.outputs)
    .find(([, info]) => info.entryPoint === "demo/app.js");
  if (!entry) throw Error("Missing site entry");
  const boot = await transform(await readFile(resolve(demo, "entrance-boot.js"), "utf8"),
    { loader: "js", minify: true, target: "es2022" });
  return { entry: basename(entry[0]), boot: await hashedFile(output, "boot", "js", boot.code),
    chunks: result.outputFiles.map(file => basename(file.path)) };
}

async function bundleStyles(output, html) {
  const pattern = /<link rel="stylesheet" href="([\w-]+\.css)">/g;
  const names = [...html.matchAll(pattern)].map(match => match[1]);
  if (!names.length) throw Error("Missing style entries");
  const groups = ["style", ...new Set(features.values())];
  const files = await Promise.all(groups.map(async key => {
    const group = names.filter(name => (features.get(name) || "style") === key);
    const contents = await Promise.all(group.map(name => readFile(resolve(demo, name), "utf8")));
    const result = await transform(contents.join("\n"), { loader: "css", minify: true });
    return hashedFile(output, key, "css", result.code);
  }));
  let first = true;
  const page = html.replace(pattern, () => {
    if (!first) return "";
    first = false;
    return files.map((file, i) => {
      const attr = i ? 'data-feature-style="' + groups[i] + '" data-href' : "href";
      return '<link rel="stylesheet" ' + attr + '="' + file + '">';
    }).join("\n  ");
  });
  return { page, files };
}

export async function buildWeb(destination) {
  const output = resolve(destination);
  if (output === root || output === demo || output.startsWith(demo + sep)) {
    throw Error("Choose a separate build directory");
  }
  await mkdir(output, { recursive: true });
  if ((await readdir(output)).length) throw Error("Output directory must be empty");
  const html = await readFile(resolve(demo, "index.html"), "utf8");
  const [scripts, styles] = await Promise.all([
    bundleScripts(output), bundleStyles(output, html)
  ]);
  const page = styles.page.replace('src="entrance-boot.js"', 'src="' + scripts.boot + '"')
    .replace('src="app.js"', 'src="' + scripts.entry + '"');
  await cp(resolve(demo, "assets"), resolve(output, "assets"), { recursive: true });
  await writeFile(resolve(output, "index.html"), page);
  const manifest = { ...scripts, styles: styles.files };
  await writeFile(resolve(output, "release.json"), JSON.stringify(manifest, null, 2) + "\n");
  return manifest;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw Error("Usage: node scripts/build-web.mjs <empty-dir>");
  console.log("Web release:", await buildWeb(process.argv[2]));
}
