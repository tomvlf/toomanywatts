// SPDX-License-Identifier: Apache-2.0
import { defineConfig, bindings } from 'cf/config';
// The optional same-origin OAuth routes (phase 3, decision D5): the Worker entry is imported
// with the cf-worker attribute and is never bundled into the SPA build.
import * as entrypoint from './worker/index.ts' with { type: 'cf-worker' };

export default defineConfig({
	worker: {
		name: 'toomanywatts',
		compatibilityDate: '2026-12-19',
		entrypoint,
		assets: { notFoundHandling: 'single-page-application' },
		// The worker serves the SPA through the assets binding; without this declaration
		// env.ASSETS is undefined and every client route throws (error 1101). The OAuth
		// client id is a public value (PKCE public client) declared as a secret so its
		// value stays out of the repo; set it outside the config (dashboard or API).
		env: {
			ASSETS: bindings.assets(),
			INTERVALS_CLIENT_ID: bindings.secret()
		},
		workersDev: false,
		previewUrls: false,
		observability: { enabled: false }
	}
});
