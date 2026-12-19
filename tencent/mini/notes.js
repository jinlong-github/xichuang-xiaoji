import { bodyJson, reject, revision, statement, validateDomain } from "../../server/http.js";
import { noteIdentifier } from "../../server/note-input.js";
import { putValidatedNote } from "../../server/notes.js";
import { parseJournalText, journalFields } from "../../demo/journal-input.js";

async function photoRows(env, access, id, descriptors, note) {
  if (!Array.isArray(descriptors) || descriptors.length > 8) reject(400, "每篇最多 8 张照片。");
  const previous = (await statement(env.DB,
    "SELECT * FROM access_photos WHERE note_id=?", id).all()).results;
  const rows = [], uploads = [];
  for (const descriptor of descriptors) {
    if (!descriptor || typeof descriptor.id !== "string") reject(400, "配图编号无效。");
    let row = previous.find(photo => photo.id === descriptor.id);
    if (!row) {
      row = await statement(env.DB, "SELECT * FROM mini_uploads WHERE id=? AND owner=? " +
        "AND note_id=? AND expires_at>?", descriptor.id, access.user.id, id, Date.now()).first();
      if (!row) reject(409, "配图暂存已失效，请重新上传。");
      uploads.push(row.id);
    }
    if (!note.photos.some(photo => photo.path === row.path) ||
        rows.some(photo => photo.path === row.path || photo.id === row.id)) {
      reject(400, "配图路径重复或正文中缺少配图引用。");
    }
    rows.push(row);
  }
  return { rows, previous, uploads };
}

function uploadClaim(db, data, access) {
  if (!data.uploads.length) return {};
  const placeholders = data.uploads.map(() => "?").join(",");
  const sql = "(SELECT COUNT(*) FROM mini_uploads WHERE id IN (" + placeholders + ")" +
    " AND owner=? AND note_id=? AND expires_at>?)=?";
  const values = [...data.uploads, access.user.id, data.id, Date.now(), data.uploads.length];
  const consumed = "DELETE FROM mini_uploads WHERE id IN (" + placeholders + ") " +
    "AND EXISTS (SELECT 1 FROM access_notes WHERE id=? AND revision=?)";
  return { claimGuard: { sql, values },
    extraWrites: [statement(db, consumed, ...data.uploads, data.id, data.revision)] };
}

export async function saveNativeNote(request, env, access, identifier) {
  const id = noteIdentifier(identifier);
  const input = await bodyJson(request, 400000);
  const note = validateDomain(() => parseJournalText(input));
  const fields = validateDomain(() => journalFields(input, note));
  const data = { id, path: input.path, note, fields, published: input.published === true,
    expected: revision(input.revision, true), revision: crypto.randomUUID(),
    ...await photoRows(env, access, id, input.assets || [], note) };
  Object.assign(data, uploadClaim(env.DB, data, access));
  return putValidatedNote(request, env, access, data);
}
