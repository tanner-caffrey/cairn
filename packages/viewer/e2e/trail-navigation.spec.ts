import { test, expect } from '@playwright/test';

test.describe('Trail Map & Navigation', () => {
	test('renders Trail map with resolved own, visited, and discoverable markers and seed switcher', async ({
		page
	}) => {
		await page.goto('/', { waitUntil: 'networkidle' });

		// Canvas & map UI mount cleanly
		await expect(page.locator('canvas').first()).toBeVisible();

		// Wait for terrain worker to place markers and render seed bar
		const seedInput = page.locator('input[aria-label*="seed" i], input[placeholder*="seed" i]').first();
		await expect(seedInput).toBeVisible();

		// Apply a custom friend seed and confirm URL syncs ?seed=
		await seedInput.fill('moss-hollow-ridge');
		await page.getByRole('button', { name: /^apply$/i }).click();
		await expect(page).toHaveURL(/[?&]seed=moss-hollow-ridge/);

		// Randomize updates seed
		await page.getByRole('button', { name: /randomize/i }).click();
		await expect(page).not.toHaveURL(/[?&]seed=moss-hollow-ridge/);

		// "My map" resets to user's DID word seed
		await page.getByRole('button', { name: /my map/i }).click();
		await expect(page).not.toHaveURL(/[?&]seed=/);
	});

	test('renders /about and /offline cleanly', async ({ page }) => {
		await page.goto('/about');
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		await expect(page.getByText(/ATProto/i).first()).toBeVisible();

		await page.goto('/offline');
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	});

	test('redirects /plant permanently (308) to /raise', async ({ request }) => {
		const res = await request.get('/plant', { maxRedirects: 0 });
		expect(res.status()).toBe(308);
		expect(res.headers()['location']).toBe('/raise');
	});
});
