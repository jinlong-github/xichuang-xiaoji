import { bodyJson, json, reject, validateDomain } from "./http.js";
import { requirePermissions } from "./grants.js";
import { sharedRecord, expectRevision, saveShared } from "./shared-room.js";
import { changeDates, dateView } from "../demo/date-model.js";

const key = "room.dates";
const permission = "anniversaryManage";

export async function routeDates(request, env, access) {
  if (request.method === "GET") {
    return json({ dates: dateView(await sharedRecord(env, access, key)) });
  }
  if (request.method !== "PUT") reject(405, "不支持此操作。");
  requirePermissions(access, [permission]);
  const input = await bodyJson(request, 4096);
  const record = await sharedRecord(env, access, key);
  expectRevision(input, record);
  const items = validateDomain(() => changeDates(record.value?.items || [],
    input, crypto.randomUUID()));
  const saved = await saveShared(request, env, access, {
    key, permission, value: { items }, expected: record.revision
  });
  return json({ dates: dateView(saved) });
}
