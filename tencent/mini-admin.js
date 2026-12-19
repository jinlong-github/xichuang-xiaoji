import { database, createPool } from "./postgres.js";
import { statement } from "../server/http.js";

const [action, email] = process.argv.slice(2);
if (action !== "revoke" || !email || email.length > 320) {
  throw Error("Usage: node tencent/mini-admin.js revoke account@example.com");
}
const pool = createPool();
try {
  const db = database(pool);
  const normalized = email.trim().toLowerCase();
  await db.batch([
    statement(db, "DELETE FROM mini_wechat_bindings WHERE subject IN " +
      "(SELECT subject FROM login_accounts WHERE email=?)", normalized),
    statement(db, "DELETE FROM login_sessions WHERE subject IN " +
      "(SELECT subject FROM login_accounts WHERE email=?)", normalized)
  ]);
  console.log("已撤销该账号的微信绑定及所有设备会话；未修改小记、照片和原站权限。");
} finally { await pool.end(); }
