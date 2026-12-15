import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const PORT = 5179;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const SYSTEM_CHROME = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find(
	(path) => existsSync(path)
);

export default defineConfig({
	testDir: './e2e',
	fullyParallel: false,
	workers: 1,
	retries: 0,
	timeout: 30_000,
	expect: {
		timeout: 10_000
	},
	reporter: [['list']],
	use: {
		baseURL: BASE_URL,
		headless: true,
		launchOptions: SYSTEM_CHROME ? { executablePath: SYSTEM_CHROME } : undefined,
		trace: 'retain-on-failure'
	},
	webServer: {
		command: `MOCK_MODE=true npx vite dev --host 127.0.0.1 --port ${PORT} --strictPort`,
		url: `${BASE_URL}/about`,
		reuseExistingServer: false,
		timeout: 60_000
	}
});
