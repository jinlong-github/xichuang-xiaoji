import { randomBytes, randomUUID } from "node:crypto";
import { passwordHash } from "./password.js";
import { statement } from "../server/http.js";

export async function provision(db, action, email, subject) {
  const password = randomBytes(24).toString("base64url");
  const salt = randomBytes(16).toString("hex");
  const digest = await passwordHash(password, salt);
  const result = await db.batch(accountWrites(db, action, email, subject, salt, digest));
  if (!result[0].meta.changes) throw new Error("账户已存在或与目标绑定不符");
  return password;
}

function accountWrites(db, action, email, subject, salt, digest) {
  if (action === "reset") return [
    statement(db, "UPDATE login_accounts SET salt=?,digest=? WHERE email=?", salt, digest, email),
    statement(db, "DELETE FROM login_sessions WHERE subject IN " +
      "(SELECT subject FROM login_accounts WHERE email=?)", email)
  ];
  const insert = "INSERT INTO login_accounts (subject,email,salt,digest) ";
  if (action === "link") {
    if (!subject) throw new Error("必须提供已核实的旧账户主体 ID");
    return [statement(db, insert + "SELECT subject,lower(email),?,? FROM access_users " +
      "WHERE subject=? AND lower(email)=? ON CONFLICT DO NOTHING", salt, digest, subject, email)];
  }
  return [statement(db, insert + "SELECT ?,?,?,? WHERE NOT EXISTS " +
    "(SELECT 1 FROM access_users WHERE lower(email)=?) ON CONFLICT DO NOTHING",
  randomUUID(), email, salt, digest, email)];
}
