// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from '@playwright/test';

const port = Number(process.env.E2E_PERFORMANCE_PORT ?? 4175);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
	testDir: 'e2e',
	testMatch: 'swimming-performance.spec.ts',
	workers: 1,
	use: {
		baseURL,
		screenshot: 'only-on-failure',
		storageState: {
			cookies: [],
			origins: [
				{
					origin: baseURL,
					localStorage: [{ name: 'tmw.welcome', value: 'seen' }]
				}
			]
		}
	},
	webServer: {
		command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
		url: baseURL
	}
});
