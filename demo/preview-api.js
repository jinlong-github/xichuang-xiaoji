import { previewMode, previewSlot, previewSession } from "./preview-mode.js";
import { previewTransaction } from "./preview-store.js";
import { previewNotes } from "./preview-notes.js";
import { previewWishes, previewLetters, previewDecor } from "./preview-social.js";
import { previewPet, previewRitual, previewSignal } from "./preview-companion.js";
import { previewGame } from "./preview-games.js";
import { previewPlans, previewMood } from "./preview-life.js";
import { fail, previewJson } from "./preview-records.js";
import { previewDates } from "./preview-dates.js";
import { previewAnswers, previewAnswerHistory } from "./preview-answers.js";

export function dispatchPreview(data, path, method, input, slot, now = Date.now()) {
  if (path === "/api/session" && method === "GET") return previewSession(slot);
  if (path.startsWith("/api/notes")) return previewNotes(data, path, method, input);
  const room = /^\/api\/room\/(wishes|letters)(?:\/([\w-]+))?$/.exec(path);
  if (room) return (room[1] === "wishes" ? previewWishes : previewLetters)(
    data, room[2], method, input, slot, now);
  if (path === "/api/room/dates") return previewDates(data, method, input, now);
  if (path === "/api/room/plans") return previewPlans(data, method, input, slot, now);
  if (path === "/api/room/mood") return previewMood(data, method, input, slot, now);
  if (path === "/api/room/answers") return previewAnswers(data, method, input, slot, now);
  if (path === "/api/room/answers/history") return previewAnswerHistory(data, method, slot, now);
  if (path === "/api/room/decor") return previewDecor(data, method, input, now);
  if (path === "/api/room/pet") return previewPet(data, method, input, slot, now);
  if (path === "/api/room/ritual") return previewRitual(data, method, input, now);
  if (path === "/api/room/signal") return previewSignal(data, method, input, slot, now);
  const game = /^\/api\/room\/game\/(gomoku|junqi)$/.exec(path);
  if (game) return previewGame(data, game[1], method, input, slot, now);
  fail(404, "此接口仅在正式账号模式下可用。");
}

export async function previewFetch(path, options = {}) {
  if (!previewMode()) fail(403, "当前不是开发体验模式。");
  const method = options.method || "GET";
  const slot = previewSlot();
  if (path === "/api/session" && method === "GET") return previewSession(slot);
  const body = options.body instanceof FormData ? options.body : previewJson(options.body);
  const scope = path.startsWith("/api/notes") ? "notes" :
    path === "/api/room/decor" ? "decor" :
      path.startsWith("/api/room/answers") ? "answers" : "state";
  return previewTransaction(method !== "GET",
    data => dispatchPreview(data, path, method, body, slot), scope);
}
