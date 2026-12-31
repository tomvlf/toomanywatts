// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from '@playwright/test';

const port = 5198;
export default defineConfig({
	testDir: '.',
	testMatch: 'screenshots.spec.ts',
	workers: 1,
	timeout: 120_000,
	reporter: 'list',
	outputDir: '../../test-results/play-store',
	use: {
		baseURL: `https://localhost:${port}`,
		ignoreHTTPSErrors: true,
		timezoneId: 'UTC',
		locale: 'en-GB'
	},
	webServer: {
		command: `npm run dev -- --port ${port} --strictPort`,
		cwd: '../..',
		url: `https://localhost:${port}`,
		ignoreHTTPSErrors: true
	}
});
