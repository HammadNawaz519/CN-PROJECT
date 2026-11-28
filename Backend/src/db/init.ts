import fs from "fs";
import path from "path";
import { query, closePool } from "./client";

export async function initDb(): Promise<void> {
  console.log("[DB INIT] Running schema initialization...");
  const schemaPath = path.join(__dirname, "schema.sql");
  const sql = fs.readFileSync(schemaPath, "utf-8");

  await query(sql);
  console.log("[DB INIT] Schema initialized successfully!");
}

if (require.main === module) {
  initDb()
    .then(() => closePool())
    .catch((err) => {
      console.error("[DB INIT FAILED]", err);
      process.exit(1);
    });
}
