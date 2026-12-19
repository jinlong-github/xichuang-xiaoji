import { readFile, writeFile, mkdir } from "node:fs/promises";

const names = ["markdown", "story-time", "participants", "life-model", "date-model",
  "gomoku", "junqi"];
const root = new URL("../", import.meta.url);
const dir = new URL("miniprogram/lib/shared/", root);
const check = process.argv.includes("--check");
if (!check) await mkdir(dir, { recursive: true });
for (const name of names) {
  const input = await readFile(new URL("demo/" + name + ".js", root), "utf8");
  const exports = [];
  const body = input
    .replace(/^import \{ ([^}]+) \} from "(\.\/[^"]+)";$/gm,
      (_, bindings, from) => `const { ${bindings} } = require("${from}");`)
    .replace(/^export (const|function) (\w+)/gm, (_, kind, key) => {
      exports.push(key);
      return kind + " " + key;
    });
  if (/^\s*(?:import|export)\b/m.test(body)) throw new Error("Unsupported module: " + name);
  const result = "// Generated from demo/" + name + ".js. Do not edit.\n" + body +
    "\nmodule.exports = {\n  " + exports.join(",\n  ") + "\n};\n";
  const file = new URL(name + ".js", dir);
  if (check) {
    if (await readFile(file, "utf8") !== result) throw new Error("Stale shared model: " + name);
  } else {
    await writeFile(file, result);
  }
}
