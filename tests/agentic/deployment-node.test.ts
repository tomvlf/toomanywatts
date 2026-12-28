// SPDX-License-Identifier: Apache-2.0
/** @file Keeps the Node versions recorded for Cloudflare deployment compatible with the app. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const packageJson = JSON.parse(readFileSync('package.json', 'utf8')) as {
	engines?: { node?: string };
};
const minimum = packageJson.engines?.node?.match(/>=\s*(\d+)/)?.[1];
const runtimes = {
	'docs/deployment.md': readFileSync('docs/deployment.md', 'utf8').match(
		/NODE_VERSION=(\d+)/
	)?.[1],
	'.github/workflows/deploy-cloudflare.yml': readFileSync(
		'.github/workflows/deploy-cloudflare.yml',
		'utf8'
	).match(/node-version:\s*(\d+)/)?.[1]
};

it('keeps the recorded Cloudflare runtimes compatible with package engines', () => {
	expect(minimum, 'package.json engines.node must declare a minimum major').toBeDefined();
	for (const [file, version] of Object.entries(runtimes)) {
		expect(version, `${file} must declare its Node major`).toBeDefined();
		expect(Number(version), `${file} must satisfy Node >=${minimum}`).toBeGreaterThanOrEqual(
			Number(minimum)
		);
	}
});
