// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { INTERVALS_ORIGIN } from '../../src/lib/contexts/integrations/domain/model';
import { OPENSTREETMAP } from '../../src/lib/contexts/app-shell/domain/basemap';

/** Resolve the template's `${name}` constants, so the test reads the policy as nginx sends it. */
function policy() {
	const source = readFileSync('scripts/finalize.mjs', 'utf8');
	const constants = Object.fromEntries(
		Array.from(source.matchAll(/^const (\w+) = '([^']*)';$/gm), (m) => [m[1], m[2]])
	);
	const template = source.match(/^const csp = `(.*)`;$/m)?.[1] ?? '';
	return template.replace(/\$\{(\w+)\}/g, (_, name) => constants[name] ?? `\${${name}}`);
}

const directive = (name: string) =>
	policy()
		.split(';')
		.map((part) => part.trim().split(/\s+/))
		.find(([key]) => key === name)
		?.slice(1);

it('admits only the tile host and Intervals.icu besides the app itself', () => {
	const tiles = `https://${OPENSTREETMAP.host}`;
	expect(directive('connect-src')).toEqual(["'self'", tiles, INTERVALS_ORIGIN]);
	expect(directive('img-src')).toEqual(["'self'", tiles]);
	expect(directive('default-src')).toEqual(["'self'"]);
	expect(policy()).not.toMatch(/unsafe-(inline|eval)/);
});
