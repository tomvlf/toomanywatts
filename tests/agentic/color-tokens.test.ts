// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/** Literal colors: hex, rgb()/hsl() functions and the named colors used before tokens existed. */
const literal = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(|\b(?:white|black)\b/i;

it('keeps every app-shell color in the base.css token block', () => {
	const css = readFileSync('src/routes/base.css', 'utf8');
	const tokens = css.match(/:root\s*\{[^}]*--color-[^}]*\}/)?.[0] ?? '';
	expect(tokens, 'token block').not.toBe('');
	const outside = css
		.replace(tokens, '')
		.split('\n')
		.filter((line) => literal.test(line.replace(/\/\*.*?\*\//g, '')));
	expect(outside).toEqual([]);
});
