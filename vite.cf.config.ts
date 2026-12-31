// SPDX-License-Identifier: Apache-2.0
/**
 * @file Standalone Cloudflare build. Wraps the SPA build (`build/`, produced by
 * `npm run build`) and the worker entrypoint declared in `cloudflare.config.ts`
 * into `.cloudflare/output` (Build Output Specification v1), which
 * `cf deploy --prebuilt` uploads.
 *
 * Kept separate from `vite.config.ts` on purpose: `@cloudflare/vite-plugin`
 * takes over the Vite environments, which collides with SvelteKit's own build
 * (it rejects SvelteKit's `ssr` environment options and breaks its client
 * manifest). The plugin officially supports TanStack Start and React Router,
 * not SvelteKit, so the Cloudflare build runs as its own vite invocation after
 * the SPA build. `publicDir` copies `build/` into the client environment,
 * which the plugin collects as the worker's static assets.
 */
import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';

export default defineConfig({
	// The SPA build output becomes the worker's static assets.
	publicDir: 'build',
	plugins: [cloudflare()]
});
