import { test, expect } from '@playwright/test';

test.describe('Raise, Starter Templates, Settings, Circle Members & Delete', () => {
	test('Starter Templates prefill Raise form, raising creates working short URL, and duplicate slug returns 409', async ({
		page,
		request
	}) => {
		const slug = `e2e-sanctuary-${Date.now().toString(36)}`;
		await page.goto('/raise', { waitUntil: 'networkidle' });

		await expect(page.getByRole('heading', { name: /mark a place/i })).toBeVisible();

		// Click Sanctuary starter template -> prefills tags / private tokens / charm
		await page.getByRole('button', { name: /sanctuary/i }).click();
		const allowPrivateCheckbox = page.getByLabel(/allow private notes/i);
		await expect(allowPrivateCheckbox).toBeChecked();

		// Click Circle Shrine -> switches visibility to private (reveals Circle members input)
		await page.getByRole('button', { name: /circle shrine/i }).click();
		await expect(page.getByLabel(/initial circle members/i)).toBeVisible();

		// Switch back to Sanctuary (public) to raise a public cairn
		await page.getByRole('button', { name: /sanctuary/i }).click();

		await page.getByLabel(/^title/i).fill('E2E Pine Sanctuary');
		await page.getByLabel(/url slug/i).fill(slug);
		await page.getByLabel(/^description/i).fill('Raised during Playwright E2E testing.');

		await page.getByRole('button', { name: /^raise cairn$/i }).click();
		await page.waitForURL(`**/c/pilgrim.test/${slug}`);
		await expect(page.getByRole('heading', { name: 'E2E Pine Sanctuary' })).toBeVisible();

		// Duplicate slug returns 409
		const dupRes = await request.post('/api/cairns/create', {
			data: { name: slug, title: 'Duplicate Attempt' }
		});
		expect(dupRes.status()).toBe(409);

		// Visit QR page to get short code and verify 302 redirect works
		await page.goto(`/c/pilgrim.test/${slug}/qr`, { waitUntil: 'networkidle' });
		const shortUrlText = await page.locator('code').first().innerText();
		const shortPath = new URL(shortUrlText).pathname;
		const redirectRes = await request.get(shortPath, { maxRedirects: 0 });
		expect(redirectRes.status()).toBe(302);
		expect(redirectRes.headers()['location']).toContain(`/c/pilgrim.test/${slug}`);

		// Update title in Settings, then delete via Danger Zone two-step confirm
		await page.goto(`/c/pilgrim.test/${slug}/settings`, { waitUntil: 'networkidle' });
		await page.getByLabel(/^title/i).fill('E2E Pine Sanctuary Updated');
		await page.getByRole('button', { name: /save changes/i }).click();
		await expect(page.getByRole('status')).toBeVisible();

		// Danger Zone two-step delete
		await page.getByRole('button', { name: /^delete cairn$/i }).click();
		await page.getByRole('button', { name: /yes, delete cairn/i }).click();
		await page.waitForURL('**/journal');

		// Deleted cairn now returns 404
		const goneRes = await request.get(`/c/pilgrim.test/${slug}`);
		expect(goneRes.status()).toBe(404);
	});

	test('raises a private Circle Cairn and manages Circle members in Settings', async ({
		page
	}) => {
		const slug = `e2e-circle-${Date.now().toString(36)}`;
		await page.goto('/raise', { waitUntil: 'networkidle' });

		await page.getByRole('button', { name: /circle shrine/i }).click();
		await page.getByLabel(/^title/i).fill('E2E Winter Circle');
		await page.getByLabel(/url slug/i).fill(slug);
		await page.getByRole('button', { name: /^raise cairn$/i }).click();

		await page.waitForURL(`**/c/pilgrim.test/${slug}`);
		await expect(page.getByRole('heading', { name: 'E2E Winter Circle' })).toBeVisible();
		await expect(page.getByText('Circle', { exact: true }).first()).toBeVisible();

		// Go to Settings and add/remove a Circle member
		await page.goto(`/c/pilgrim.test/${slug}/settings`, { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: /circle members/i })).toBeVisible();

		await page.getByLabel(/add by handle or did/i).fill('moss.test');
		await page.getByRole('button', { name: /add member/i }).click();
		await expect(page.getByText(/did:plc:mock-keeper-789/)).toBeVisible();

		await page.getByRole('button', { name: /^remove$/i }).first().click();
		await expect(page.getByText(/member removed from circle/i)).toBeVisible();
	});
});
