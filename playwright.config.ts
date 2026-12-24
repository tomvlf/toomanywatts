// SPDX-License-Identifier: Apache-2.0
import { defineConfig } from '@playwright/test';
// E2E_PORT lets parallel runs (several worktrees or agents) take their own port.
const port = Number(process.env.E2E_PORT ?? 5174);
const baseURL = `https://localhost:${port}`;
export default defineConfig({
	testDir: 'e2e',
	use: { baseURL, ignoreHTTPSErrors: true, screenshot: 'only-on-failure' },
	webServer: {
		command: `npm run dev -- --port ${port} --strictPort`,
		url: baseURL,
		ignoreHTTPSErrors: true
	}
});
