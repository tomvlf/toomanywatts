// SPDX-License-Identifier: Apache-2.0
// Minimal Vitest config for the coach plan review probe, so the repo's own config
// (SvelteKit/PWA plugins, src-only include) stays untouched.
// Run from the repo root:
//   npx vitest run --config proposals/coach-plan-review/vitest.probe.config.ts
import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
	root: repoRoot,
	resolve: { alias: { $lib: resolve(repoRoot, 'src/lib') } },
	test: {
		include: ['proposals/coach-plan-review/*.test.ts']
	}
});
