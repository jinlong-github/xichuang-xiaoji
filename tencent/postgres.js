import pg from "pg";
import { readFileSync } from "node:fs";

// Epoch milliseconds in journal columns fit within the JavaScript safe integer range.
pg.types.setTypeParser(20, value => {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new RangeError("数据库整数超出安全范围");
  return number;
});

export function createPool() {
  const { PGHOST: host, PGDATABASE: database, PGUSER: user, PGPASSWORD: password,
    PGSSLROOTCERT: caPath } = process.env;
  if (!host || !database || !user || !password) throw new Error("缺少 PostgreSQL 配置");
  const pool = new pg.Pool({ host, database, user, password, max: 3,
    connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000, statement_timeout: 15000,
    ssl: { rejectUnauthorized: true, ca: caPath ? readFileSync(caPath) : undefined } });
  pool.on("error", () => console.error("数据库空闲连接已断开"));
  return pool;
}

class Statement {
  constructor(client, sql, values = []) {
    Object.assign(this, { client, sql, values });
  }
  bind(...values) { return new Statement(this.client, this.sql, values); }
  execute(client = this.client) {
    let index = 0;
    const text = this.sql.replaceAll("?", () => "$" + ++index);
    return client.query(text, this.values);
  }
  async first() { return (await this.execute()).rows[0] ?? null; }
  async all() { return { results: (await this.execute()).rows }; }
  async run() { return { meta: { changes: (await this.execute()).rowCount } }; }
}

export function database(pool) {
  return {
    prepare(sql) { return new Statement(pool, sql); },
    async batch(statements) {
      const client = await pool.connect();
      let broken = false;
      try {
        await client.query("BEGIN");
        // Serialize journal and permission batches across function instances.
        await client.query("SELECT pg_advisory_xact_lock(471028)");
        const results = [];
        for (const statement of statements) {
          const { rowCount } = await statement.execute(client);
          results.push({ meta: { changes: rowCount } });
        }
        try {
          await client.query("COMMIT");
        } catch (error) {
          error.commitUncertain = true;
          throw error;
        }
        return results;
      } catch (error) {
        try { await client.query("ROLLBACK"); } catch { broken = true; }
        throw error;
      } finally {
        client.release(broken);
      }
    }
  };
}
