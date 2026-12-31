// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from 'cf/config';
// The optional same-origin OAuth routes (phase 3, decision D5): the Worker entry is imported
// with the cf-worker attribute and is never bundled into the SPA build.
import * as entrypoint from './worker/index.ts' with { type: 'cf-worker' };

export default defineConfig({
	worker: {
		name: 'toomanywatts',
		compatibilityDate: '2026-12-19',
		entrypoint,
		assets: { notFoundHandling: 'single-page-application' },
		workersDev: false,
		previewUrls: false,
		observability: { enabled: false }
	}
});
