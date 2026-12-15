import { test, expect } from '@playwright/test';

test.describe('Reports & Admin Blocklist', () => {
	test('submits a report via ReportModal, blocks from /admin/blocklist, verifies blocklist state, and unblocks cleanly', async ({
		page,
		request
	}) => {
		const targetCairnUrl = '/c/fern.test/ridge-overlook';
		const reportNote = `E2E moderation report ${Date.now().toString(36)}`;
		await page.goto(targetCairnUrl, { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: 'Ridge Overlook' })).toBeVisible();

		// Open ReportModal and submit report
		await page.getByRole('button', { name: /^report$/i }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog).toBeVisible();
		await dialog.getByLabel(/additional context/i).fill(reportNote);
		await dialog.getByRole('button', { name: /submit report/i }).click();
		await expect(dialog.getByText(/report.*received/i)).toBeVisible();
		await dialog.getByRole('button', { name: /^close$/i }).last().click();

		// Review in /admin/blocklist
		await page.goto('/admin/blocklist', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: /blocklist/i }).first()).toBeVisible();
		await expect(page.getByText(reportNote)).toBeVisible();

		// Block the reported cairn
		await page.getByRole('button', { name: /^block cairn$/i }).first().click();
		await expect(page.getByText(/blocked cairn and resolved report/i)).toBeVisible();

		// Confirm API reflects blocked item and cairn page shows admin preview notice
		const apiRes = await request.get('/api/admin/blocklist');
		expect(apiRes.status()).toBe(200);
		const apiData = (await apiRes.json()) as {
			blocked: Array<{ id: string; target: string }>;
		};
		expect(
			apiData.blocked.some((b) =>
				b.target.includes('at://did:plc:mock-wanderer-456/garden.cairn.definition/3lf5k2m8x4q2a')
			)
		).toBe(true);

		await page.goto(targetCairnUrl, { waitUntil: 'networkidle' });
		await expect(page.getByText(/currently hidden on the cairn\.garden blocklist/i)).toBeVisible();

		// Unblock cleanly from /admin/blocklist
		await page.goto('/admin/blocklist', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: /^unblock$/i }).first().click();
		await expect(page.getByText(/unblocked|removed/i)).toBeVisible();
	});
});
