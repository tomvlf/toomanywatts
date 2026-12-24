// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from 'vitest/config';
import { withPwa as SvelteKitPWA } from '@vite-pwa/sveltekit';
import ssl from '@vitejs/plugin-basic-ssl';
import kit from './kit.config.js';
import { resolve } from 'node:path';
import { bundledPackages } from './scripts/bundled-packages.mjs';
import thresholds from './tests/coverage.json' with { type: 'json' };

export default defineConfig(({ command, isPreview }) =>
	isPreview
		? {
				build: { outDir: 'build' },
				preview: { host: '0.0.0.0', port: 4173, allowedHosts: ['coding.vanliefde.eu'] }
			}
		: {
				resolve: { alias: { $lib: resolve('src/lib') } },
				// Workers bundle their own packages; record them for licenses.txt like the client's.
				worker: { plugins: () => [bundledPackages()] },
				plugins: [
					bundledPackages(),
					command === 'serve' && !isPreview && !process.env.VITEST && ssl(),
					SvelteKitPWA(kit, {
						strategies: 'buildSW',
						filename: 'service-worker.js',
						registerType: 'prompt',
						injectRegister: 'script',
						devOptions: { enabled: true, type: 'module' },
						kit: { adapterFallback: '200.html', spa: true },
						buildSW: {
							swSrc: 'src/service-worker.ts',
							// The service worker ships Workbox; record it for licenses.txt too.
							plugins: () => [bundledPackages()],
							globPatterns: [
								'client/_app/immutable/**/*.{js,css}',
								// The activity page's typeface, self-hosted so it draws the same offline.
								'client/_app/immutable/**/albert-sans-*.woff2',
								// The activities page's typeface, self-hosted so it draws the same offline.
								'client/_app/immutable/**/figtree-*.woff2',
								// The ride cockpit's typeface, self-hosted so it draws the same offline.
								'client/_app/immutable/**/gabarito-*.woff2',
								// The library page's typeface, self-hosted so it draws the same offline.
								'client/_app/immutable/**/rethink-sans-*.woff2',
								'client/icons/*.png',
								'client/manifest.webmanifest',
								// Licenses & credits in Settings links here; it must open offline too.
								'client/licenses.txt',
								// The calibrated library index and category chunks (static, about 47 KiB gzip),
								// so the catalog and workout details work offline from first install.
								'client/workouts/*.json.gz',
								// Named-climb manifest is local and small; individual packs stay
								// on demand until a matching track asks for one.
								'client/climbs/manifest.json'
							]
						},
						manifest: {
							name: 'Too Many Watts',
							short_name: 'TMW',
							display: 'standalone',
							orientation: 'any',
							start_url: '/',
							scope: '/',
							theme_color: '#f4f7fa',
							background_color: '#f4f7fa',
							icons: ['192', '512', 'maskable-512', '1024'].map((name) => {
								const size = name.replace('maskable-', '');
								return {
									src: `/icons/${name}.png`,
									sizes: `${size}x${size}`,
									type: 'image/png',
									purpose: name === size ? 'any' : 'maskable'
								};
							})
						}
					})
				],
				test: {
					setupFiles: ['fake-indexeddb/auto'],
					include: ['src/**/*.test.ts', 'tests/agentic/*.test.ts'],
					coverage: {
						provider: 'v8',
						include: ['src/lib/contexts/**/{domain,application,infrastructure,ui}/**/*.ts'],
						thresholds
					}
				}
			}
);
