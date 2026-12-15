# @cairn-garden/viewer

SvelteKit 2 + Svelte 5 web application for **Cairn**, deployed to **Cloudflare Workers** (`@sveltejs/adapter-cloudflare`) with **Cloudflare D1**.

## Development

```bash
# Run local Vite dev server (mock mode enabled by default in dev)
npm run dev

# Apply D1 schema locally for Wrangler preview
npx wrangler d1 migrations apply cairn-db --local

# Preview production Worker locally with Wrangler
npm run build && npm run preview
```

## Configuration

See [`.env.example`](./.env.example) for environment variables and secrets (`OAUTH_PRIVATE_KEY_JWK`, `SESSION_SECRET`, `VIEW_COUNT_SALT`, `ALLOWED_DIDS`, `ALLOWED_HANDLES`, `ADMIN_DIDS`, `BYPASS_ALLOWLIST`, `MOCK_MODE`, `APP_URL`, `ENABLE_SPACES_SCOPE`).

D1 binding (`DB`) and observability settings are configured in [`wrangler.jsonc`](./wrangler.jsonc).
