import { reject, statement } from "./http.js";

export async function throttle(db, key, limit) {
  const now = Date.now();
  const sql = "INSERT INTO access_rate_limits (key,failures,window_start) VALUES (?,1,?) " +
    "ON CONFLICT(key) DO UPDATE SET failures=CASE WHEN access_rate_limits.window_start<? " +
    "THEN 1 ELSE access_rate_limits.failures+1 END,window_start=CASE " +
    "WHEN access_rate_limits.window_start<? THEN excluded.window_start " +
    "ELSE access_rate_limits.window_start END RETURNING failures";
  const cutoff = now - 900000;
  const row = await statement(db, sql, key, now, cutoff, cutoff).first();
  if (row.failures > limit) reject(429, "尝试过于频繁，请稍后重试。");
}
