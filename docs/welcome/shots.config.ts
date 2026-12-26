// SPDX-License-Identifier: Apache-2.0
// Photographs the app for static/welcome. Run from the repository root:
//   npx playwright test -c docs/welcome/shots.config.ts && node docs/welcome/shots.build.mjs
import { defineConfig } from '@playwright/test';
const baseURL = 'https://localhost:5197';
export default defineConfig({
	testDir: '.',
	testMatch: 'shots.spec.ts',
	fullyParallel: true,
	workers: 3,
	timeout: 110_000,
	reporter: 'line',
	outputDir: '../../test-results/welcome-shots',
	use: { baseURL, ignoreHTTPSErrors: true, timezoneId: 'UTC', locale: 'en-GB' },
	webServer: {
		command: 'npm run dev -- --port 5197 --strictPort',
		cwd: '../..',
		url: baseURL,
		ignoreHTTPSErrors: true
	}
});
