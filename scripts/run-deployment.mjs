import { spawnSync } from "node:child_process";

const [command, ...args] = process.argv.slice(2);
if (!["dev", "build"].includes(command)) {
  throw new Error("Expected dev or build.");
}
const target = process.env.DEPLOYMENT_TARGET ||
  (process.env.SITES_MANAGED_LINUX_CONTAINER === "1" ? "sites" : "tencent");
if (!["sites", "tencent"].includes(target)) {
  throw new Error("DEPLOYMENT_TARGET must be sites or tencent.");
}
if (!process.env.npm_execpath) {
  throw new Error("Run this command through npm run dev or npm run build.");
}
console.log(`Using ${target} deployment target.`);
const result = spawnSync(process.execPath,
  [process.env.npm_execpath, "run", `${command}:${target}`, "--", ...args],
  { stdio: "inherit" });
if (result.error) throw result.error;
if (result.signal) process.kill(process.pid, result.signal);
else process.exitCode = result.status ?? 1;
