import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

const base = "http://127.0.0.1:19000";
async function get(path, type) {
  const signal = AbortSignal.timeout(3000);
  const response = await fetch(base + path, { redirect: "error", signal });
  assert.equal(response.status, 200, path);
  assert.ok(response.headers.get("content-type")?.includes(type), path);
  return response;
}

for (let i = 0; i < 30; i++) {
  try {
    await get("/", "text/html");
    break;
  } catch (error) {
    if (i === 29) throw error;
    await delay(500);
  }
}
for (const path of ["/", "/?mode=demo"]) {
  const html = await (await get(path, "text/html")).text();
  assert.match(html, /<html[^>]+data-account-release="true"/);
  assert.doesNotMatch(html, /data-(dev|static)-preview="true"/);
  for (const [, file] of html.matchAll(/(?:src|href)="([\w.-]+\.(js|css))"/g)) {
    await get("/" + file, file.endsWith(".js") ? "javascript" : "text/css");
  }
}
await get("/login.html", "text/html");
await get("/signin.css", "text/css");
await get("/login.js", "javascript");
await get("/game-link.js", "javascript");
const session = await get("/api/session", "application/json");
assert.match(session.headers.get("cache-control"), /no-store/);
const guest = await session.json();
assert.deepEqual([guest.user, guest.canReadPrivate, guest.canWrite], [null, false, false]);
console.log("PASS: production mode, login assets and guest boundaries");
