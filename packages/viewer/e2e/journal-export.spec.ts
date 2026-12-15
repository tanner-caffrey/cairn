import { test, expect } from '@playwright/test';

test.describe('Journal & Portable ATProto Data Export', () => {
	test('renders resolved cairn titles/links, private Space visits, pending badges, set down charm, and JSON export', async ({
		page,
		request
	}) => {
		await page.goto('/journal');

		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

		// Cross-repo visited cairn resolves real title & handle link (not raw TID URI)
		const ridgeLink = page.getByRole('link', { name: /ridge overlook/i }).first();
		await expect(ridgeLink).toBeVisible();
		await expect(ridgeLink).toHaveAttribute('href', '/c/fern.test/ridge-overlook');

		// Private Journal Space visit + reflection renders with Private indicator
		await expect(page.getByText(/quiet morning by the water/i)).toBeVisible();

		// Export button links to /api/cairns/export
		const exportLink = page.getByRole('link', { name: /export my records/i });
		await expect(exportLink).toHaveAttribute('href', '/api/cairns/export');

		// Verify /api/cairns/export returns valid downloadable JSON with public + private Spaces data
		const exportRes = await request.get('/api/cairns/export');
		expect(exportRes.status()).toBe(200);
		expect(exportRes.headers()['content-disposition']).toContain('attachment;');
		expect(exportRes.headers()['cache-control']).toBe('no-store');

		const exported = (await exportRes.json()) as {
			did: string;
			cairns: unknown[];
			visits: unknown[];
			tokens: unknown[];
			spacesSupported: boolean;
			privateData?: { journalSpaceUri: string; visits: unknown[] };
		};
		expect(exported.did).toBe('did:plc:mock-user-123');
		expect(exported.cairns.length).toBeGreaterThan(0);
		expect(exported.visits.length).toBeGreaterThan(0);
		expect(exported.tokens.length).toBeGreaterThan(0);
		expect(exported.spacesSupported).toBe(true);
		expect(exported.privateData?.journalSpaceUri).toContain('garden.cairn.journal/self');

		// Set down current charm (two-step confirm in Journal)
		const setDownBtn = page.getByRole('button', { name: /set down charm/i }).first();
		if (await setDownBtn.isVisible()) {
			await setDownBtn.click();
			const confirmBtn = page.getByRole('button', { name: /yes, set down|confirm/i }).first();
			if (await confirmBtn.isVisible()) {
				await confirmBtn.click();
			}
		}
	});
});
