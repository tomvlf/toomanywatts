// SPDX-License-Identifier: Apache-2.0
/**
 * @file Builds and validates the Cloudflare Build Output (`.cloudflare/output`).
 *
 * Runs the standalone Cloudflare vite build (`vite.cf.config.ts`), which wraps
 * the SPA build (`build/`) and the worker entrypoint from `cloudflare.config.ts`
 * into the Build Output Specification that `cf deploy --prebuilt` uploads, then
 * proves the output carries what production needs: the OAuth worker bundle, the
 * SPA assets with their headers, and the `.csp.conf` upload exclusion. Fails
 * loudly when any of that is missing, so the Workers Builds pipeline cannot
 * deploy a broken worker.
 *
 * Run `npm run build` first: the SPA build output is the asset source.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const OUTPUT = '.cloudflare/output/v1';
const WORKER = `${OUTPUT}/workers/default`;

if (!existsSync('build/index.html'))
	throw Error('build/index.html is missing: run npm run build before npm run build:cf.');

// The standalone Cloudflare build: worker entrypoint + SPA assets into .cloudflare/output.
execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--config', 'vite.cf.config.ts'], {
	stdio: 'inherit'
});

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const expect = (condition, message) => {
	if (!condition) throw Error(`Cloudflare build output invalid: ${message}`);
};

// The root config names its producer; the worker config carries our worker settings.
const root = read(`${OUTPUT}/config.json`);
expect(root.producer?.name === '@cloudflare/vite-plugin', 'root config.json has no plugin producer');

const worker = read(`${WORKER}/worker.config.json`);
expect(worker.name === 'toomanywatts', `worker name is ${worker.name}, expected toomanywatts`);
expect(worker.compatibilityDate === '2026-12-19', 'compatibilityDate differs from cloudflare.config.ts');
expect(worker.assets?.notFoundHandling === 'single-page-application', 'assets must fall back to the SPA shell');
expect(worker.observability?.enabled === false, 'observability must stay disabled');
expect(worker.workersDev === false && worker.previewUrls === false, 'workersDev and previewUrls must stay off');
expect(worker.manifest?.mainModule === 'index.js', 'worker manifest must point at index.js');

// The env bindings must be declared: without ASSETS the worker's pass-through throws
// (error 1101) on every client route, and without INTERVALS_CLIENT_ID the OAuth route
// stays absent. The secret's value is set outside the config, never in the repo.
expect(worker.env?.ASSETS?.type === 'assets', 'env must declare the ASSETS assets binding');
expect(worker.env?.INTERVALS_CLIENT_ID?.type === 'secret', 'env must declare INTERVALS_CLIENT_ID as a secret');

// The bundle is the OAuth route worker, bundled from cloudflare.config.ts's entrypoint.
const bundle = readFileSync(`${WORKER}/bundle/index.js`, 'utf8');
expect(bundle.includes('/api/intervals-oauth/exchange'), 'bundle lacks the OAuth exchange route');
expect(bundle.includes('/api/intervals-oauth/config'), 'bundle lacks the OAuth config route');

// The SPA assets ship with their headers; .csp.conf stays out of the upload via .assetsignore.
for (const asset of ['index.html', '200.html', 'welcome.html', '_headers', 'service-worker.js'])
	expect(existsSync(`${WORKER}/assets/${asset}`), `assets lack ${asset}`);
const assetsignore = readFileSync(`${WORKER}/assets/.assetsignore`, 'utf8');
expect(assetsignore.split('\n').includes('.csp.conf'), 'assets .assetsignore must exclude .csp.conf');

console.log('Cloudflare build output validated: worker bundle + SPA assets in .cloudflare/output.');
