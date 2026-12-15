import { test, expect } from '@playwright/test';

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

test.describe('Auth, OAuth Metadata & Edge Media', () => {
	test('serves valid OAuth client metadata with granular scopes', async ({ request }) => {
		const res = await request.get('/oauth-client-metadata.json');
		expect(res.status()).toBe(200);
		expect(res.headers()['cache-control']).toContain('max-age=300');

		const meta = (await res.json()) as Record<string, unknown>;
		expect(typeof meta.client_id).toBe('string');
		expect(String(meta.client_id)).toContain('http://localhost?');
		expect(meta.application_type).toBe('native');
		expect(meta.token_endpoint_auth_method).toBe('none');
		expect(meta.dpop_bound_access_tokens).toBe(true);

		const scope = String(meta.scope);
		expect(scope).toContain('atproto');
		expect(scope).toContain('blob:image/*');
		expect(scope).toContain('repo:garden.cairn.definition');
		expect(scope).toContain('repo:garden.cairn.charm');
		expect(scope).toContain('repo:garden.cairn.tokenDisplay');
		expect(scope).not.toContain('transition:generic');
	});

	test('serves JWKS endpoint with 1h Cache-Control', async ({ request }) => {
		const res = await request.get('/oauth-jwks.json');
		expect(res.status()).toBe(200);
		expect(res.headers()['cache-control']).toBe('public, max-age=3600');

		const jwks = (await res.json()) as { keys: unknown[] };
		expect(Array.isArray(jwks.keys)).toBe(true);
	});

	test('renders 1200x630 themed PNG OG card with PNG magic header', async ({ request }) => {
		const res = await request.get('/api/og?title=Cairn&preset=hearth&creator=pilgrim.test');
		expect(res.status()).toBe(200);
		expect(res.headers()['content-type']).toBe('image/png');
		expect(res.headers()['cache-control']).toContain('max-age=3600');

		const buf = await res.body();
		expect(buf.byteLength).toBeGreaterThan(10_000);
		expect(Array.from(buf.subarray(0, 8))).toEqual(PNG_MAGIC);
		expect(buf.readUInt32BE(16)).toBe(1200);
		expect(buf.readUInt32BE(20)).toBe(630);
	});

	test('generates QR codes in both SVG and PNG formats', async ({ request, baseURL }) => {
		const target = encodeURIComponent(`${baseURL}/c/test-code`);

		const svgRes = await request.get(`/api/qr?url=${target}&format=svg`);
		expect(svgRes.status()).toBe(200);
		expect(svgRes.headers()['content-type']).toContain('image/svg+xml');
		const svgText = await svgRes.text();
		expect(svgText).toContain('<svg');

		const pngRes = await request.get(`/api/qr?url=${target}&format=png&size=256`);
		expect(pngRes.status()).toBe(200);
		expect(pngRes.headers()['content-type']).toBe('image/png');
		const pngBuf = await pngRes.body();
		expect(Array.from(pngBuf.subarray(0, 8))).toEqual(PNG_MAGIC);
	});

	test('supports mock dev sign-in flow on /login', async ({ page }) => {
		await page.goto('/login', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible();

		const mockBtn = page.getByRole('button', { name: /use mock account/i });
		await expect(mockBtn).toBeVisible();
		await mockBtn.click();

		await page.waitForURL('**/journal');
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	});
});
