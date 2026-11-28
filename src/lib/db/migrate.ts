import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

export async function runMigrations(url: string) {
  const client = postgres(url, { max: 1, max_lifetime: null, onnotice: () => {} });
  try {
    // Keep the session lock until the connection closes so replicas migrate one at a time.
    await client`select pg_advisory_lock(hashtext('runway:drizzle:migrate'))`;
    await migrate(drizzle({ client }), { migrationsFolder: path.join(process.cwd(), "drizzle") });
    console.log("[db] migrations up to date");
  } finally {
    await client.end();
  }
}
