import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const RETRYABLE_READ_OPS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);

function isTransientConnectionError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: unknown }).code;
  if (
    code === "P1017" ||
    code === "P1001" ||
    code === "ECONNRESET" ||
    code === "ETIMEDOUT" ||
    code === "EPIPE"
  ) {
    return true;
  }
  const msg = String((err as { message?: unknown }).message ?? "").toLowerCase();
  return (
    msg.includes("connection terminated unexpectedly") ||
    msg.includes("server has closed the connection") ||
    msg.includes("kind: closed") ||
    msg.includes("connection reset") ||
    msg.includes("socket hang up")
  );
}

function normalizeConnectionString(
  rawUrl: string | undefined
): string | undefined {
  if (!rawUrl) return rawUrl;
  try {
    const url = new URL(rawUrl);
    if (
      url.searchParams.get("sslmode") === "require" &&
      !url.searchParams.has("uselibpqcompat")
    ) {
      url.searchParams.set("sslmode", "verify-full");
    }
    return url.toString();
  } catch {
    return rawUrl;
  }
}

function createPrismaClient() {
  const connectionString = normalizeConnectionString(process.env.DATABASE_URL);
  const pool =
    globalForPrisma.pgPool ??
    new Pool({
      connectionString,
      max: 10,
      // Close idle connections cleanly after 20s — well before Neon's 5-min auto-suspend
      // terminates sockets remotely and triggers "Error { kind: Closed }" logs.
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 15_000,
      keepAlive: true,
    });

  if (!globalForPrisma.pgPool) {
    pool.on("error", (err) => {
      if (process.env.NODE_ENV === "development") {
        console.warn("[pg-pool] idle client error:", err.message);
      }
    });
    globalForPrisma.pgPool = pool;
  }

  const adapter = new PrismaPg(pool);
  const baseClient = new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

  const extended = baseClient.$extends({
    query: {
      $allModels: {
        async $allOperations({ operation, args, query }) {
          try {
            return await query(args);
          } catch (err) {
            if (
              RETRYABLE_READ_OPS.has(operation) &&
              isTransientConnectionError(err)
            ) {
              await new Promise((resolve) => setTimeout(resolve, 250));
              return await query(args);
            }
            throw err;
          }
        },
      },
    },
  });

  return extended as unknown as PrismaClient;
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  pgPool: Pool | undefined;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (!globalForPrisma.prisma) {
  globalForPrisma.prisma = prisma;
}
