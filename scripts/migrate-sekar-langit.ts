import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
neonConfig.webSocketConstructor = ws;

async function migrate() {
  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connectionString) {
    console.error("DATABASE_URL atau POSTGRES_URL belum diisi.");
    process.exit(1);
  }

  const pool = new Pool({ connectionString });
  const client = await pool.connect();
  const sqlPath = path.resolve(process.cwd(), "refs/sekar_langit_migration.sql");
  const sqlContent = fs.readFileSync(sqlPath, "utf8");

  console.log("Menerapkan refs/sekar_langit_migration.sql (idempoten, tanpa hapus data)...");
  try {
    await client.query(sqlContent);
    console.log("Migrasi Sekar Langit selesai.");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      /* file sudah memuat BEGIN/COMMIT */
    }
    console.error("Migrasi Sekar Langit gagal:", error);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
