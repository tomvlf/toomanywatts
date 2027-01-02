// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export default defineConfig({
	testDir: fileURLToPath(new URL('.', import.meta.url)),
	testMatch: 'targeted.spec.ts',
	workers: 1,
	reporter: 'list',
	use: {
		baseURL: process.env.REVIEW_BASE_URL ?? 'http://localhost:4173',
		ignoreHTTPSErrors: true,
		locale: 'en-GB',
		timezoneId: 'UTC',
		viewport: { width: 390, height: 844 }
	}
});
