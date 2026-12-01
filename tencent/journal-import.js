// Credentials and pending invites are issued afresh at cutover.
const tables = ["access_users", "access_permissions", "access_notes", "access_photos",
  "access_settings", "access_audit"];

export async function importJournal(source, client) {
  try {
    source.exec("BEGIN");
    await client.query("BEGIN");
    await client.query("LOCK TABLE " + [...tables, "login_accounts", "access_invites"].join(",") +
      " IN ACCESS EXCLUSIVE MODE");
    for (const table of [...tables, "login_accounts", "access_invites"]) {
      const result = await client.query("SELECT 1 FROM " + table + " LIMIT 1");
      if (result.rowCount) throw new Error("目标库必须为空: " + table);
    }
    for (const table of tables) {
      const columns = (await client.query("SELECT * FROM " + table + " LIMIT 0"))
        .fields.map(field => field.name);
      const names = columns.join(",");
      const params = columns.map((_, index) => "$" + (index + 1)).join(",");
      const sql = "INSERT INTO " + table + " (" + names + ") VALUES (" + params + ")";
      let count = 0;
      for (const row of source.prepare("SELECT " + names + " FROM " + table).iterate()) {
        await client.query(sql, columns.map(name => row[name]));
        count++;
      }
      console.log(table, count);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    source.exec("ROLLBACK");
  }
}
