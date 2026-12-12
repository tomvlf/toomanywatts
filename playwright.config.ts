// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from '@playwright/test';
const baseURL = 'https://localhost:5174';
export default defineConfig({
	testDir: 'e2e',
	use: { baseURL, ignoreHTTPSErrors: true, screenshot: 'only-on-failure' },
	webServer: {
		command: 'npm run dev -- --port 5174 --strictPort',
		url: baseURL,
		ignoreHTTPSErrors: true
	}
});
