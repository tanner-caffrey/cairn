# Cairn Viewer

Web interface for Cairn - digital shrines for prayer, memory, offering, and witness.

## Development

```bash
# From repo root
npm install
npm run dev -w @cairn-garden/viewer
```

Open [http://localhost:3000](http://localhost:3000) to view the app.

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

```bash
cp .env.example .env.local
```

Required for production:
- `KV_REST_API_URL` - Upstash Redis URL
- `KV_REST_API_TOKEN` - Upstash Redis token

Optional:
- `NEXT_PUBLIC_BASE_URL` - Custom domain URL (e.g., `https://cairn.garden`)

## Deployment

### Vercel

1. Import the repo and set root directory to `packages/viewer`
2. Add environment variables in Vercel dashboard
3. Deploy

### Custom Domain

1. Add domain in Vercel dashboard (Settings > Domains)
2. Configure DNS records as instructed by Vercel
3. Set `NEXT_PUBLIC_BASE_URL` to `https://yourdomain.com`
4. Redeploy to apply changes

The OAuth client metadata will automatically use the custom domain for authentication flows.
