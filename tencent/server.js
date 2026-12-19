import { createServer } from "node:http";
import { handleApi } from "../server/router.js";
import { database, createPool } from "./postgres.js";
import { bucket } from "./cos.js";
import { resolveIdentity, login, logout } from "./auth.js";
import { handleMiniApi } from "./mini-api.js";
import { staticSite } from "./static.js";
import { sendResponse } from "./http-response.js";

const origin = new URL(process.env.PUBLIC_ORIGIN);
if (origin.protocol !== "https:" || origin.origin !== process.env.PUBLIC_ORIGIN) {
  throw new Error("PUBLIC_ORIGIN 必须是规范的 HTTPS 来源");
}
const DB = database(createPool());
const assets = process.argv.includes("--source") ? "../demo/" : "../dist/site/";
const site = await staticSite(new URL(assets, import.meta.url));
const base = { DB, resolveIdentity, login, logout,
  ACCESS_ADMIN_EMAIL: process.env.ACCESS_ADMIN_EMAIL };

async function serve(input) {
  if (!input.url.startsWith("/") || /[\\\r\n]/.test(input.url) || input.url.startsWith("//")) {
    return new Response(null, { status: 400 });
  }
  const url = new URL(origin.origin + input.url);
  const headers = new Headers();
  for (const [key, value] of Object.entries(input.headers)) {
    if (value !== undefined) headers.set(key, String(value));
  }
  if (!url.pathname.startsWith("/api/")) return site(url.pathname, input.method, headers);
  const BUCKET = bucket(headers);
  for (const key of [...headers.keys()]) if (key.startsWith("x-scf-")) headers.delete(key);
  const body = ["GET", "HEAD"].includes(input.method) ? undefined : input;
  const request = new Request(url, { method: input.method, headers, body, duplex: "half" });
  const env = { ...base, BUCKET };
  if (url.pathname.startsWith("/api/mini/")) {
    return process.env.MINIPROGRAM_ENABLED === "1" ? handleMiniApi(request, env) :
      new Response(null, { status: 404 });
  }
  return handleApi(request, env);
}

createServer(async (input, output) => {
  try {
    await sendResponse(output, await serve(input), input.method);
  } catch {
    if (output.headersSent || output.destroyed) output.destroy();
    else {
      output.writeHead(500, { "Cache-Control": "no-store" });
      output.end();
    }
  }
}).listen(9000, "0.0.0.0");
