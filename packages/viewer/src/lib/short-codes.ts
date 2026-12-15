import { Redis } from "@upstash/redis";
import crypto from "crypto";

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

// In-memory fallback for local dev / mock mode when Redis env vars are not set
const memoryCodes = new Map<string, ShortCodeData>();
const memoryUriToCode = new Map<string, string>();

const SHORT_CODE_PREFIX = "shortcode";
const SHORT_CODE_URI_PREFIX = "shortcode:uri";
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
  "raise",
  "plant",
  "journal",
]);

export interface ShortCodeData {
  cairnUri: string;
  creatorDid: string;
  creatorHandle: string;
  cairnName: string;
  createdAt: string;
}

export interface CreateShortCodeParams {
  cairnUri: string;
  creatorDid: string;
  creatorHandle: string;
  cairnName: string;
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
  const redis = getRedis();
  if (!redis) {
    return !memoryCodes.has(code);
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
 * Store a short code mapping and its reverse URI lookup in Redis (or memory fallback).
 */
export async function storeShortCode(code: string, data: ShortCodeData): Promise<void> {
  const redis = getRedis();
  if (!redis) {
    memoryCodes.set(code, data);
    memoryUriToCode.set(data.cairnUri, code);
    return;
  }
  await Promise.all([
    redis.set(`${SHORT_CODE_PREFIX}:${code}`, data),
    redis.set(`${SHORT_CODE_URI_PREFIX}:${data.cairnUri}`, code),
  ]);
}

/**
 * Look up a short code and return the cairn data.
 */
export async function lookupShortCode(code: string): Promise<ShortCodeData | null> {
  const redis = getRedis();
  if (!redis) {
    return memoryCodes.get(code) ?? null;
  }
  const data = await redis.get<ShortCodeData>(`${SHORT_CODE_PREFIX}:${code}`);
  return data ?? null;
}

/**
 * Look up an existing short code by cairn AT-URI via reverse lookup.
 */
export async function lookupShortCodeByUri(cairnUri: string): Promise<string | null> {
  const redis = getRedis();
  if (!redis) {
    return memoryUriToCode.get(cairnUri) ?? null;
  }
  const code = await redis.get<string>(`${SHORT_CODE_URI_PREFIX}:${cairnUri}`);
  return code ?? null;
}

/**
 * Delete a short code (and its reverse URI lookup if present).
 */
export async function deleteShortCode(code: string): Promise<void> {
  const existing = await lookupShortCode(code);
  const redis = getRedis();
  if (!redis) {
    memoryCodes.delete(code);
    if (existing?.cairnUri) {
      memoryUriToCode.delete(existing.cairnUri);
    }
    return;
  }
  const deletions: Promise<unknown>[] = [redis.del(`${SHORT_CODE_PREFIX}:${code}`)];
  if (existing?.cairnUri) {
    deletions.push(redis.del(`${SHORT_CODE_URI_PREFIX}:${existing.cairnUri}`));
  }
  await Promise.all(deletions);
}

/**
 * Delete the short code and reverse lookup associated with a cairn URI (e.g., on cairn deletion).
 */
export async function deleteShortCodeForCairn(cairnUri: string): Promise<void> {
  const code = await lookupShortCodeByUri(cairnUri);
  const redis = getRedis();
  if (!redis) {
    memoryUriToCode.delete(cairnUri);
    if (code) {
      memoryCodes.delete(code);
    }
    return;
  }
  const deletions: Promise<unknown>[] = [
    redis.del(`${SHORT_CODE_URI_PREFIX}:${cairnUri}`),
  ];
  if (code) {
    deletions.push(redis.del(`${SHORT_CODE_PREFIX}:${code}`));
  }
  await Promise.all(deletions);
}

/**
 * Return the existing short code for a cairn URI, or generate and store a new one.
 */
export async function getOrCreateShortCodeForCairn(
  params: CreateShortCodeParams
): Promise<string> {
  const existingCode = await lookupShortCodeByUri(params.cairnUri);
  if (existingCode) {
    const existingData = await lookupShortCode(existingCode);
    if (existingData) {
      return existingCode;
    }
  }

  const code = await generateUniqueShortCode();
  await storeShortCode(code, {
    ...params,
    createdAt: new Date().toISOString(),
  });
  return code;
}

/**
 * Generate and store a short code for a cairn (idempotent via reverse lookup).
 */
export async function createShortCodeForCairn(
  params: CreateShortCodeParams
): Promise<string> {
  return getOrCreateShortCodeForCairn(params);
}
