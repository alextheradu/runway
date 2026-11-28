import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { apiKeys, db, trackers, type Tracker } from "../db";

const hashKey = (secret: string) => createHash("sha256").update(secret).digest("hex");

export async function createApiKey(trackerId: string, name: string, createdByEmail: string) {
  const secret = `rw_${randomBytes(32).toString("base64url")}`;
  await db.insert(apiKeys).values({ trackerId, name, prefix: secret.slice(0, 9), hash: hashKey(secret), createdByEmail });
  return secret;
}

export async function trackerFromRequest(request: Request): Promise<Tracker | null> {
  const header = request.headers.get("authorization") ?? "";
  const secret = header.match(/^Bearer\s+(rw_[\w-]{20,})$/i)?.[1];
  if (!secret) return null;
  const [row] = await db
    .select({ tracker: trackers, keyId: apiKeys.id })
    .from(apiKeys)
    .innerJoin(trackers, eq(apiKeys.trackerId, trackers.id))
    .where(eq(apiKeys.hash, hashKey(secret)))
    .limit(1);
  if (!row) return null;
  await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, row.keyId));
  return row.tracker;
}
