import { ApiError, json, reject } from "../server/http.js";
import { requireIdentity, session } from "../server/identity.js";
import { dispatch } from "../server/router.js";
import { issueSession, resolveSessionToken, revokeSession } from "./auth.js";

const resources = [
  [/^\/api\/(?:session|notes)$/, ["GET"]],
  [/^\/api\/notes\/(?:draft(?::|%3A))?[\w-]{1,100}$/i, ["PUT", "DELETE"]],
  [/^\/api\/photos\/[\w-]+$/, ["GET", "HEAD"]],
  [/^\/api\/room\/(?:dates|plans|game\/(?:gomoku|junqi))$/, ["GET", "PUT"]]
];

function miniToken(request) {
  return /^Bearer ([\w-]{43})$/.exec(request.headers.get("Authorization") || "")?.[1];
}

function enforceNativeTransport(request) {
  // Unlike browser sessions, credentials must be supplied explicitly on each request.
  if (request.headers.get("X-Xichuang-Client") !== "miniprogram" ||
      request.headers.has("Cookie") || request.method === "OPTIONS") {
    reject(403, "请使用小程序客户端。");
  }
}

export async function handleMiniApi(request, env) {
  try {
    enforceNativeTransport(request);
    const path = new URL(request.url).pathname.replace(/^\/api\/mini\//, "/api/");
    const method = request.method;
    if (path === "/api/login" && method === "POST") {
      return json(await issueSession(request, env.DB, true));
    }
    const token = miniToken(request);
    const scoped = { ...env, resolveIdentity: () => resolveSessionToken(env.DB, token, true) };
    const access = await session(request, scoped);
    requireIdentity(access);
    if (path === "/api/logout" && method === "POST") {
      await revokeSession(env.DB, token, true);
      return json({ ok: true });
    }
    if (!resources.some(([pattern, methods]) => pattern.test(path) && methods.includes(method))) {
      reject(404, "小程序未开放此接口。");
    }
    return await dispatch(request, scoped, access, path);
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status);
    console.error("journal_miniprogram_api_internal_error");
    return json({ error: "操作未完成，请稍后重试。" }, 500);
  }
}
