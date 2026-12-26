// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from '@playwright/test';
// E2E_PORT lets parallel runs (several worktrees or agents) take their own port.
const port = Number(process.env.E2E_PORT ?? 5174);
const baseURL = `https://localhost:${port}`;
export default defineConfig({
	testDir: 'e2e',
	// No spec shares state between its tests, so one long file can fill several workers.
	fullyParallel: true,
	// CI runners have few cores; at home the memory is the limit, not the cores.
	workers: Number(process.env.E2E_WORKERS) || (process.env.CI ? 2 : 3),
	// In CI a shard mixes files: the list shows each test and its time, GitHub marks the failures.
	reporter: process.env.CI ? [['list'], ['github']] : 'list',
	use: { baseURL, ignoreHTTPSErrors: true, screenshot: 'only-on-failure' },
	webServer: {
		command: `npm run dev -- --port ${port} --strictPort`,
		url: baseURL,
		ignoreHTTPSErrors: true
	}
});
