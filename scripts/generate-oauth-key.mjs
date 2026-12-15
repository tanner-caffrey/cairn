#!/usr/bin/env node
/**
 * Generate an ES256 (P-256) JWK for ATProto confidential OAuth client authentication.
 *
 * Usage:
 *   node scripts/generate-oauth-key.mjs
 *
 * Copy the printed OAUTH_PRIVATE_KEY_JWK=... line into your environment
 * (e.g., Vercel Environment Variables or packages/viewer/.env.local).
 */

import { generateKeyPairSync, randomBytes } from "node:crypto";

const { privateKey } = generateKeyPairSync("ec", {
  namedCurve: "P-256",
});

const dateTag = new Date().toISOString().slice(0, 10);
const suffix = randomBytes(4).toString("hex");
const kid = `cairn-${dateTag}-${suffix}`;

const jwk = {
  ...privateKey.export({ format: "jwk" }),
  kid,
  alg: "ES256",
};

console.log("# Generated ES256 OAuth private JWK (keep secret; never commit)");
console.log(`OAUTH_PRIVATE_KEY_JWK=${JSON.stringify(jwk)}`);
