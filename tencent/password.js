import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);

export async function passwordHash(password, salt) {
  const bytes = await derive(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 160 << 20 });
  return bytes.toString("hex");
}

export async function matches(password, account) {
  const actual = await passwordHash(password, account.salt);
  return timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(account.digest, "hex"));
}
