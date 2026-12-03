import { ApiError, json, protectMutation } from "./http.js";
import { claimAdmin, session } from "./identity.js";
import { acceptInvite, inviteUser, listUsers, revokeUser, updateUser } from "./users.js";
import { deleteNote, listNotes, putNote } from "./notes.js";
import { readPhoto } from "./photos.js";
import { getAnniversary, setAnniversary } from "./settings.js";
import { updatePermissions } from "./user-permissions.js";
import { routeRoom } from "./room.js";

async function dispatch(request, env, access, path) {
  const method = request.method;
  if (path === "/api/session" && method === "GET") return json(access);
  if (path === "/api/session/claim-admin" && method === "POST") {
    return claimAdmin(request, env, access);
  }
  if (path === "/api/users" && method === "GET") return listUsers(env, access);
  if (path === "/api/invites/accept" && method === "POST") {
    return acceptInvite(request, env, access);
  }
  const invite = /^\/api\/users\/([^/]+)\/invite$/.exec(path);
  if (invite && method === "POST") return inviteUser(request, env, access, invite[1]);
  const grant = /^\/api\/users\/([^/]+)\/permissions$/.exec(path);
  if (grant && method === "PATCH") return updatePermissions(request, env, access, grant[1]);
  const user = /^\/api\/users\/([^/]+)$/.exec(path);
  if (user && method === "PATCH") return updateUser(request, env, access, user[1]);
  if (user && method === "DELETE") return revokeUser(request, env, access, user[1]);
  if (path.startsWith("/api/room/")) return routeRoom(request, env, access, path);
  if (path === "/api/notes" && method === "GET") return listNotes(env, access);
  const note = /^\/api\/notes\/([^/]+)$/.exec(path);
  if (note && method === "PUT") return putNote(request, env, access, decodeURIComponent(note[1]));
  if (note && method === "DELETE") {
    return deleteNote(request, env, access, decodeURIComponent(note[1]));
  }
  const photo = /^\/api\/photos\/([\w-]+)$/.exec(path);
  if (photo && ["GET", "HEAD"].includes(method)) return readPhoto(request, env, access, photo[1]);
  if (path === "/api/anniversary" && method === "GET") return getAnniversary(env);
  if (path === "/api/anniversary" && ["PUT", "DELETE"].includes(method)) {
    return setAnniversary(request, env, access);
  }
  return json({ error: "接口不存在或不支持此操作。" }, 404);
}

export async function handleApi(request, env) {
  try {
    protectMutation(request);
    if (!env.DB || !env.BUCKET) return json({ error: "服务暂不可用，请稍后重试。" }, 503);
    const path = new URL(request.url).pathname;
    if (request.method === "POST" && path === "/api/login" && env.login) {
      return await env.login(request, env.DB);
    }
    if (request.method === "POST" && path === "/api/logout" && env.logout) {
      return await env.logout(request, env.DB);
    }
    const access = await session(request, env);
    return await dispatch(request, env, access, path);
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status);
    return json({ error: "操作未完成，请刷新后重试。" }, 500);
  }
}
