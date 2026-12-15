import { test, expect } from '@playwright/test';

test.describe('Cairn Visitation, All Token Types, Spaces Privacy, Moderation & QR', () => {
	test('Cairn page renders adaptive NavBar (no BottomNav), counts, VisitFlow, link validation, private note, and creator ModerationPanel', async ({
		page
	}) => {
		// Gratitude Altar has allowText, allowImage, allowLink enabled and hasn't been visited yet in mock data
		await page.goto('/c/pilgrim.test/gratitude-altar', { waitUntil: 'networkidle' });

		// Adaptive NavBar inside .cairn-themed, and NO BottomNav
		await expect(page.locator('.cairn-themed header, .cairn-themed nav').first()).toBeVisible();
		await expect(page.locator('nav[aria-label="Mobile navigation"]')).toHaveCount(0);

		// Quiet protocol counts + creator view count
		await expect(page.getByText(/visits?[\s\S]*tokens?[\s\S]*views?/i)).toBeVisible();

		// Private Journal Space visit with reflection
		const privateVisitCheckbox = page.getByLabel(/keep visit private in my journal/i);
		await expect(privateVisitCheckbox).toBeVisible();
		await privateVisitCheckbox.check();
		await page
			.getByLabel(/personal reflection/i)
			.fill('E2E quiet reflection in my private Space.');
		await page.getByRole('button', { name: /mark visit/i }).click();
		await expect(page.getByText('Visited ✓')).toBeVisible();

		// Link validation rejects http://
		const linkInput = page.getByLabel(/link/i);
		await linkInput.fill('http://insecure.example.com');
		await page.getByRole('button', { name: /leave a token/i }).click();
		await expect(page.getByRole('alert')).toContainText(/https:\/\//i);

		// Valid https:// link + text token succeeds
		await linkInput.fill('https://atproto.com/specs/atp');
		await page.getByLabel(/note \(optional\)/i).fill('E2E link offering');
		await page.getByRole('button', { name: /leave a token/i }).click();
		await expect(page.getByText('E2E link offering').first()).toBeVisible();

		// Switch to Forest Shrine (has allowPrivateTokens: true + pending community tokens)
		await page.goto('/c/pilgrim.test/forest-shrine', { waitUntil: 'networkidle' });

		// Leave a raiser-only private note
		const privateNoteCheckbox = page.getByLabel(/private note for raiser only/i);
		await expect(privateNoteCheckbox).toBeVisible();
		await privateNoteCheckbox.check();
		await page.getByLabel(/note \(optional\)/i).fill('E2E raiser-only confidential note');
		await page.getByRole('button', { name: /leave.*private|leave a token/i }).click();
		await expect(page.getByText('E2E raiser-only confidential note')).toBeVisible();

		// Creator ModerationPanel: Approve a pending token, then Hide a token (stored privately in Space)
		const modPanel = page.getByRole('region', { name: /token moderation/i });
		await expect(modPanel).toBeVisible();

		const approveBtn = modPanel.getByRole('button', { name: /^approve$/i }).first();
		await expect(approveBtn).toBeVisible();
		await approveBtn.click();

		// Switch to Shown tab and Hide a token -> verifies "Stored privately in your Space" notice
		await modPanel.getByRole('tab', { name: /^shown/i }).click();
		const hideBtn = modPanel.getByRole('button', { name: /^hide$/i }).first();
		await expect(hideBtn).toBeVisible();
		await hideBtn.click();
		await expect(modPanel.getByText(/stored privately in your space/i)).toBeVisible();
	});

	test('QR page toggles compact short link vs permanent DID link and shows NFC instructions', async ({
		page
	}) => {
		await page.goto('/c/pilgrim.test/forest-shrine/qr', { waitUntil: 'networkidle' });

		const urlCode = page.locator('code').first();
		await expect(urlCode).toContainText('/c/');

		await page.getByRole('tab', { name: /permanent did link/i }).click();
		await expect(urlCode).toContainText('/c/did%3Aplc%3Amock-user-123/forest-shrine');

		await page.getByRole('tab', { name: /compact short link/i }).click();
		await expect(urlCode).not.toContainText('did%3Aplc');

		await expect(page.getByRole('heading', { name: /writing an nfc tag/i })).toBeVisible();
		await expect(page.getByText(/NDEF URI/i)).toBeVisible();
	});
});
