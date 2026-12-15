import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";

const VIEW_DEDUP_TTL_SECONDS = 86_400; // 24 hours

let _redis: Redis | null = null;

function getRedis(): Redis | null {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) {
    return null;
  }
  if (!_redis) {
    _redis = new Redis({ url, token });
  }
  return _redis;
}

interface MemoryCountsStore {
  dedup: Map<string, number>;
  counts: Map<string, number>;
}

const globalForCounts = globalThis as unknown as {
  cairnMemoryCounts?: MemoryCountsStore;
};

function getMemoryStore(): MemoryCountsStore {
  if (!globalForCounts.cairnMemoryCounts) {
    globalForCounts.cairnMemoryCounts = {
      dedup: new Map<string, number>(),
      counts: new Map<string, number>(),
    };
  }
  return globalForCounts.cairnMemoryCounts;
}

function getViewSalt(): string {
  return process.env.VIEW_COUNT_SALT || "cairn-view-salt";
}

function computeViewHash(cairnUri: string, viewerKey: string): string {
  return createHash("sha256")
    .update(`${getViewSalt()}:${cairnUri}:${viewerKey}`)
    .digest("hex");
}

/**
 * Record a privacy-preserving passive view for a cairn (deduplicated per
 * salted SHA-256 viewer hash over a 24-hour window).
 *
 * Returns `true` if a new unique view was counted, `false` otherwise.
 */
export async function recordPassiveView(
  cairnUri: string,
  viewerKey: string
): Promise<boolean> {
  if (!cairnUri || !viewerKey) {
    return false;
  }

  const hash = computeViewHash(cairnUri, viewerKey);
  const dedupKey = `view:dedup:${hash}`;
  const countKey = `view:count:${cairnUri}`;

  const redis = getRedis();
  if (redis) {
    try {
      const setResult = await redis.set(dedupKey, 1, {
        nx: true,
        ex: VIEW_DEDUP_TTL_SECONDS,
      });
      if (setResult === "OK") {
        await redis.incr(countKey);
        return true;
      }
      return false;
    } catch (error) {
      console.error("Failed to record passive view in Redis:", error);
      return false;
    }
  }

  // In-memory fallback for local dev / mock mode without Redis
  const store = getMemoryStore();
  const now = Date.now();
  const expiresAt = store.dedup.get(dedupKey);
  if (expiresAt !== undefined && expiresAt > now) {
    return false;
  }

  store.dedup.set(dedupKey, now + VIEW_DEDUP_TTL_SECONDS * 1000);
  store.counts.set(cairnUri, (store.counts.get(cairnUri) ?? 0) + 1);
  return true;
}

/**
 * Read the passive view count for a cairn (creator-only display).
 */
export async function getPassiveViewCount(cairnUri: string): Promise<number> {
  if (!cairnUri) {
    return 0;
  }

  const countKey = `view:count:${cairnUri}`;
  const redis = getRedis();
  if (redis) {
    try {
      const count = await redis.get<number | string>(countKey);
      const parsed = Number(count ?? 0);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch (error) {
      console.error("Failed to read passive view count from Redis:", error);
      return 0;
    }
  }

  return getMemoryStore().counts.get(cairnUri) ?? 0;
}
