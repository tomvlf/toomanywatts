// SPDX-License-Identifier: Apache-2.0
// Photographs the app's pages without their navigation, for index.html. Run from the repository
// root: npx playwright test -c docs/prototypes/navigation/shots.config.ts
import { defineConfig } from '@playwright/test';
const baseURL = 'https://localhost:5192';
export default defineConfig({
	testDir: '.',
	testMatch: 'shots.spec.ts',
	fullyParallel: true,
	workers: 4,
	timeout: 110_000,
	reporter: 'line',
	outputDir: '../../../test-results/navigation-shots',
	use: { baseURL, ignoreHTTPSErrors: true, timezoneId: 'UTC', locale: 'en-GB' },
	webServer: {
		command: 'npm run dev -- --port 5192 --strictPort',
		cwd: '../../..',
		url: baseURL,
		ignoreHTTPSErrors: true
	}
});
