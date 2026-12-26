// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from '@playwright/test';
const baseURL = process.env.TMW_ORIGIN ?? 'http://localhost:4173';
export default defineConfig({
	testDir: 'e2e-pwa',
	use: {
		baseURL,
		screenshot: 'only-on-failure',
		// A first visit to `/` goes to the welcome page; every spec but welcome.spec.ts wants the app.
		storageState: {
			cookies: [],
			origins: [
				{
					origin: new URL(baseURL).origin,
					localStorage: [{ name: 'tmw.welcome', value: 'seen' }]
				}
			]
		}
	},
	webServer: process.env.TMW_ORIGIN
		? undefined
		: { command: 'npm run preview -- --port 4173 --strictPort', url: baseURL }
});
