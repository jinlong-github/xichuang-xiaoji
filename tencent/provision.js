import { createPool, database } from "./postgres.js";
import { provision } from "./accounts.js";

const [action, input, subject] = process.argv.slice(2);
const email = input?.trim().toLowerCase();
if (!["create", "link", "reset"].includes(action) || !/^[^\s@]+@[^\s@]+$/.test(email || "") ||
  email.length > 320) {
  throw new Error("用法: node tencent/provision.js create|reset 邮箱 或 link 邮箱 旧主体ID");
}
const pool = createPool();
try {
  const password = await provision(database(pool), action, email, subject);
  process.stdout.write(password + "\n");
} finally {
  await pool.end();
}
