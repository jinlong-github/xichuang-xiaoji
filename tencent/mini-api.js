import { ApiError, json, reject } from "../server/http.js";
import { requireIdentity, session } from "../server/identity.js";
import { listNotes, getNote, deleteNote } from "../server/notes.js";
import { readPhoto } from "../server/photos.js";
import { revokeSession } from "./auth.js";
import { nativeIdentity } from "./mini/credentials.js";
import { wechatLogin, bindWechat } from "./mini/login.js";
import { saveNativeNote } from "./mini/notes.js";
import { uploadPhoto, removeUpload, sweepUploads } from "./mini/uploads.js";
import { requireAdmin } from "../server/identity.js";

function nativeRequest(request) {
  if (request.headers.get("X-Xichuang-Client") !== "miniprogram" ||
      request.headers.has("Cookie") || request.method === "OPTIONS") {
    reject(403, "请使用小程序客户端。");
  }
}

async function dispatch(request, env, access, path) {
  const method = request.method;
  if (path === "/session" && method === "GET") return json(access);
  if (path === "/notes" && method === "GET") return listNotes(request, env, access, true);
  const note = /^\/notes\/((?:draft(?::|%3A))?[\w-]{1,100})$/i.exec(path);
  if (note) {
    const id = decodeURIComponent(note[1]);
    if (method === "GET") return getNote(env, access, id);
    if (method === "PUT") return saveNativeNote(request, env, access, id);
    if (method === "DELETE") return deleteNote(request, env, access, id);
  }
  const photo = /^\/photos\/([\w-]+)$/.exec(path);
  if (photo && ["GET", "HEAD"].includes(method)) return readPhoto(request, env, access, photo[1]);
  if (path === "/uploads" && method === "POST") return uploadPhoto(request, env, access);
  const upload = /^\/uploads\/([\w-]+)$/.exec(path);
  if (upload && method === "DELETE") return removeUpload(env, access, upload[1]);
  if (path === "/maintenance/uploads" && method === "POST") {
    requireAdmin(access);
    await sweepUploads(env);
    return json({ ok: true });
  }
  reject(404, "接口不存在。");
}

export async function handleMiniApi(request, env) {
  try {
    nativeRequest(request);
    const path = new URL(request.url).pathname.slice("/api/mini".length);
    if (request.method === "POST" && path === "/wechat/login") {
      return await wechatLogin(request, env);
    }
    if (request.method === "POST" && path === "/wechat/bind") return await bindWechat(request, env);
    const token = /^Bearer ([\w-]{43})$/.exec(request.headers.get("Authorization") || "")?.[1];
    const scoped = { ...env, resolveIdentity: () =>
      nativeIdentity(env.DB, token, env.wechatAppId || process.env.WECHAT_APPID) };
    const access = await session(request, scoped);
    requireIdentity(access);
    if (path === "/logout" && request.method === "POST") {
      await revokeSession(env.DB, token, true);
      return json({ ok: true });
    }
    return await dispatch(request, scoped, access, path);
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status);
    console.error("journal_miniprogram_api_internal_error");
    return json({ error: "操作未完成，请稍后重试。" }, 500);
  }
}
