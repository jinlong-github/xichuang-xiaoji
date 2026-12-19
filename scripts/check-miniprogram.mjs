import { readFile, readdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, root), "utf8");
const app = JSON.parse(await read("miniprogram/app.json"));
const config = JSON.parse(await read("project.config.json"));
assert.equal(config.miniprogramRoot, "miniprogram/");
assert.equal(config.compileType, "miniprogram");
for (const tab of app.tabBar.list) assert.ok(app.pages.includes(tab.pagePath));
const entries = [...app.pages, ...Object.values(app.usingComponents).map(path => path.slice(1)),
  "components/memory-card/index"];
const tags = new Set(["view", "text", "image", "input", "textarea", "button", "picker", "switch",
  "checkbox", "checkbox-group", "label", "block", "swiper", "swiper-item",
  "page-state", "memory-card"]);
for (const entry of entries) {
  const source = await read("miniprogram/" + entry + ".js");
  const wxml = await read("miniprogram/" + entry + ".wxml");
  JSON.parse(await read("miniprogram/" + entry + ".json"));
  for (const [, tag] of wxml.matchAll(/<\/?([\w-]+)/g)) {
    assert.ok(tags.has(tag), entry + ": unknown native tag " + tag);
  }
  for (const [, name] of wxml.matchAll(/(?:bind|catch)[\w:]+="(\w+)"/g)) {
    assert.match(source, new RegExp("\\b" + name + "(?:\\(|:)"), entry + ": " + name);
  }
}
async function check(directory) {
  for (const entry of await readdir(new URL(directory, root), { withFileTypes: true })) {
    const path = directory + "/" + entry.name;
    if (entry.isDirectory()) await check(path);
    else if (path.endsWith(".js")) {
      execFileSync(process.execPath, ["--check", new URL(path, root).pathname]);
    }
  }
}
await check("miniprogram");
console.log("Native project structure, handlers, and JavaScript syntax: OK");
