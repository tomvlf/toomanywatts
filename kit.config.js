// SPDX-License-Identifier: Apache-2.0
import adapter from '@sveltejs/adapter-static';

/** @type {import('@sveltejs/kit/vite').Config} */
export default {
	paths: { base: /** @type {'' | `/${string}`} */ (process.env.TMW_BASE ?? '') },
	adapter: adapter({ pages: 'build', assets: 'build', fallback: '200.html', strict: true }),
	files: { serviceWorker: 'src/kit-worker-disabled' },
	serviceWorker: { register: false }
};
