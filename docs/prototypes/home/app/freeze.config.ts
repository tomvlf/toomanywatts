// SPDX-License-Identifier: Apache-2.0
// Copies pages of the app, with sample data, into this folder: the same layout, ready for the new
// drawings. Run from the repository root:
// node scripts/one-at-a-time.mjs npx playwright test -c docs/prototypes/home/app/freeze.config.ts
import { defineConfig } from '@playwright/test';
const baseURL = 'https://localhost:5193';
export default defineConfig({
	testDir: '.',
	testMatch: 'freeze.spec.ts',
	fullyParallel: true,
	workers: 6,
	timeout: 70_000,
	reporter: 'line',
	outputDir: '../../../../test-results/freeze',
	globalTeardown: './join.ts',
	use: {
		baseURL,
		ignoreHTTPSErrors: true,
		actionTimeout: 6000,
		timezoneId: 'UTC',
		locale: 'en-GB'
	},
	webServer: {
		command: 'npm run dev -- --port 5193 --strictPort',
		cwd: '../../../..',
		url: baseURL,
		ignoreHTTPSErrors: true,
		reuseExistingServer: true
	}
});
