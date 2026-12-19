// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from 'cf/config';

export default defineConfig({
	worker: {
		name: 'toomanywatts',
		compatibilityDate: '2026-12-19',
		assets: { notFoundHandling: 'single-page-application' },
		workersDev: false,
		previewUrls: false,
		observability: { enabled: false }
	}
});
