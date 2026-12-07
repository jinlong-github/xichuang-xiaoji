import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const folder = mkdtempSync(join(tmpdir(), "xichuang-regression-"));
const npm = process.env.npm_execpath;
const python = process.env.PYTHON || "python3";
if (!npm) throw new Error("Run npm run regression after installing test dependencies.");

function run(command, args) {
  console.log("\n> " + [command, ...args].join(" "));
  const result = spawnSync(command, args, { cwd, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("Regression stage failed: " + args.join(" "));
}

try {
  run(process.execPath,
    ["scripts/encode-entrance.mjs", join(folder, "entrance.webp"), "--handoff"]);
  run(process.execPath, [npm, "test"]);
  run(process.execPath, [npm, "run", "test:tencent"]);
  run(python, ["scripts/build-offline.py", join(folder, "index.html")]);
  run(process.execPath, ["scripts/build-static-preview.mjs", join(folder, "static")]);
  run(process.execPath, [npm, "run", "build:sites"]);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
