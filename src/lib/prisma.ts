import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Cloudflare Workers 版的 Prisma client。
 *
 * Workers 不允許跨請求共用資料庫連線（會出現「Cannot perform I/O on behalf of a different request」），
 * 所以每個請求各自建立一個 client，用 WeakMap 綁在該請求的 ExecutionContext 上，請求結束後自動回收。
 * 連線字串優先用 Hyperdrive（連線池＋就近加速），本機開發則退回 DATABASE_URL。
 * 對外仍匯出同名的 `prisma`，其他檔案完全不用改。
 */

function connectionString(): string {
  try {
    const { env } = getCloudflareContext();
    const hd = (env as { HYPERDRIVE?: { connectionString: string } }).HYPERDRIVE;
    if (hd?.connectionString) return hd.connectionString;
  } catch {
    // 不在 Workers 請求內（例如 next build 時）
  }
  return process.env.DATABASE_URL || "postgresql://localhost:5432/placeholder?schema=public";
}

function createClient(): PrismaClient {
  const cs = connectionString();
  const useSSL = cs.includes("sslmode=require") || process.env.DATABASE_SSL === "true";
  const adapter = new PrismaPg({
    connectionString: cs,
    // 每個請求用完即丟，不需要保留連線
    maxUses: 1,
    ...(useSSL && { ssl: { rejectUnauthorized: false } }),
  });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["query"] : undefined,
  });
}

const perRequest = new WeakMap<object, PrismaClient>();
let outsideRequest: PrismaClient | undefined;

function currentClient(): PrismaClient {
  let ctx: object | undefined;
  try {
    ctx = getCloudflareContext().ctx as unknown as object;
  } catch {
    ctx = undefined;
  }
  if (!ctx) {
    console.warn("[prisma] 不在請求範圍內，使用共用 client")
    return (outsideRequest ??= createClient());
  }
  let client = perRequest.get(ctx);
  if (!client) {
    client = createClient();
    perRequest.set(ctx, client);
  }
  return client;
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = currentClient() as unknown as Record<string | symbol, unknown>;
    const value = client[prop];
    return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(client) : value;
  },
});
