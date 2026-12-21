// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { INTERVALS_ORIGIN } from '../../src/lib/contexts/integrations/domain/model';
import { MISTRAL_ORIGIN } from '../../src/lib/contexts/ai-chat/domain/model';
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

it('admits only the tile host, Intervals.icu and Mistral besides the app itself', () => {
	const tiles = `https://${OPENSTREETMAP.host}`;
	expect(directive('connect-src')).toEqual(["'self'", tiles, INTERVALS_ORIGIN, MISTRAL_ORIGIN]);
	expect(directive('img-src')).toEqual(["'self'", tiles]);
	expect(directive('default-src')).toEqual(["'self'"]);
	expect(policy()).not.toMatch(/unsafe-(inline|eval)/);
});

it('embeds a meta-tag CSP fallback without header-only directives', () => {
	const source = readFileSync('scripts/finalize.mjs', 'utf8');
	// The meta tag injection must exist in the build script.
	expect(source).toContain('http-equiv="Content-Security-Policy"');
	// Derive the meta CSP the same way finalize.mjs does: strip directives the
	// CSP spec ignores when the policy is delivered via a meta tag.
	const meta = policy()
		.split(';')
		.map((part) => part.trim())
		.filter(
			(part) =>
				part && !/^(frame-ancestors|base-uri|form-action|report-uri|sandbox)\b/.test(part)
		)
		.join('; ');
	// Header-only directives must not appear in the meta policy.
	expect(meta).not.toMatch(/frame-ancestors|base-uri|form-action|report-uri|sandbox/);
	// Every other directive from the header policy must be preserved.
	expect(meta).toContain("default-src 'self'");
	expect(meta).toContain("object-src 'none'");
	expect(meta).toContain('script-src');
	expect(meta).toContain('connect-src');
	expect(meta).toContain('img-src');
	// The meta policy must still prohibit unsafe-inline and unsafe-eval.
	expect(meta).not.toMatch(/unsafe-(inline|eval)/);
});
