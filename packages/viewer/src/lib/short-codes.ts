import { Redis } from "@upstash/redis";
import crypto from "crypto";

const redis = new Redis({
  url: process.env.KV_REST_API_URL!,
  token: process.env.KV_REST_API_TOKEN!,
});

const SHORT_CODE_PREFIX = "shortcode";
const CHARSET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const CODE_LENGTH = 8;

// Reserved codes that cannot be used
const RESERVED_CODES = new Set([
  "admin",
  "api",
  "about",
  "login",
  "logout",
  "dashboard",
  "settings",
  "help",
  "new",
]);

export interface ShortCodeData {
  cairnUri: string;
  creatorDid: string;
  creatorHandle: string;
  cairnName: string;
  createdAt: string;
}

/**
 * Generate a random short code using crypto-safe randomness.
 */
export function generateShortCode(length = CODE_LENGTH): string {
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes)
    .map((b) => CHARSET[b % CHARSET.length])
    .join("");
}

/**
 * Check if a short code is available (not reserved and not in use).
 */
export async function isCodeAvailable(code: string): Promise<boolean> {
  if (RESERVED_CODES.has(code.toLowerCase())) {
    return false;
  }
  const existing = await redis.get(`${SHORT_CODE_PREFIX}:${code}`);
  return existing === null;
}

/**
 * Generate a unique short code, retrying if collision occurs.
 */
export async function generateUniqueShortCode(maxAttempts = 5): Promise<string> {
  for (let i = 0; i < maxAttempts; i++) {
    const code = generateShortCode();
    if (await isCodeAvailable(code)) {
      return code;
    }
  }
  throw new Error("Failed to generate unique short code after multiple attempts");
}

/**
 * Store a short code mapping in Redis.
 */
export async function storeShortCode(code: string, data: ShortCodeData): Promise<void> {
  await redis.set(`${SHORT_CODE_PREFIX}:${code}`, data);
}

/**
 * Look up a short code and return the cairn data.
 */
export async function lookupShortCode(code: string): Promise<ShortCodeData | null> {
  const data = await redis.get<ShortCodeData>(`${SHORT_CODE_PREFIX}:${code}`);
  return data ?? null;
}

/**
 * Delete a short code (e.g., when cairn is deleted).
 */
export async function deleteShortCode(code: string): Promise<void> {
  await redis.del(`${SHORT_CODE_PREFIX}:${code}`);
}

/**
 * Generate and store a short code for a new cairn.
 * Returns the generated code.
 */
export async function createShortCodeForCairn(params: {
  cairnUri: string;
  creatorDid: string;
  creatorHandle: string;
  cairnName: string;
}): Promise<string> {
  const code = await generateUniqueShortCode();
  await storeShortCode(code, {
    ...params,
    createdAt: new Date().toISOString(),
  });
  return code;
}
