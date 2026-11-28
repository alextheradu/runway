import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
const env = { ...process.env };
let shutdown = async () => {};

if (!env.DATABASE_URL) {
  const { PGlite } = await import("@electric-sql/pglite");
  const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");

  const directory = path.join(process.cwd(), ".data", "pglite");
  await mkdir(directory, { recursive: true });
  const database = await PGlite.create(directory);
  await migrate(drizzle({ client: database }), { migrationsFolder: path.join(process.cwd(), "drizzle") });

  const port = Number(env.EMBEDDED_DB_PORT ?? 54329);
  const server = new PGLiteSocketServer({ db: database, port, host: "127.0.0.1" });
  await server.start();
  env.DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${port}/postgres`;
  env.DATABASE_MAX_CONNECTIONS = "1";
  console.log(`[dev] Embedded Postgres in .data/pglite on 127.0.0.1:${port} (delete .data to start over)`);
  shutdown = async () => {
    await server.stop();
    await database.close();
  };
}

const next = spawn(process.execPath, [path.join("node_modules", "next", "dist", "bin", "next"), "dev", ...args], {
  stdio: "inherit",
  env,
});

const stop = async (code) => {
  await shutdown().catch(() => {});
  process.exit(code ?? 0);
};
next.on("exit", (code) => stop(code));
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    next.kill(signal);
  });
}
