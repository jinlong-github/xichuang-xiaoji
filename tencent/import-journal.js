import { DatabaseSync } from "node:sqlite";
import { createPool } from "./postgres.js";
import { importJournal } from "./journal-import.js";

const source = new DatabaseSync(process.argv[2], { readOnly: true });
const pool = createPool();
const client = await pool.connect();
try {
  await importJournal(source, client);
} finally {
  source.close();
  client.release();
  await pool.end();
}
