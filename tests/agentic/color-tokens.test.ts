// SPDX-License-Identifier: Apache-2.0
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/** Literal colors: hex, rgb()/hsl() functions and the named colors used before tokens existed. */
const literal =
	/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(|:\s*(?:white|black)\b|solid (?:white|black)\b/i;

/** Every UI source takes its colors from the base.css tokens. */
const uiRoots = ['src/lib', 'src/routes'];

/**
 * Data scales keep fixed colors because the color is the data: climb grade and category
 * colors and training-zone hues.
 */
const dataScales: Record<string, RegExp> = {
	'src/lib/contexts/analysis/ui/climbs/palette.ts': /./,
	'src/lib/contexts/workouts/ui/viz/palette.ts': /./,
	// record.ts is copied unchanged from the proposal: it builds the label color from the
	// dial's own numbers, never from a literal.
	'src/lib/contexts/riding/ui/record/record.ts': /rgb\(\$\{dial\.rgb/
};

const sources = (path: string): string[] =>
	statSync(path).isDirectory()
		? readdirSync(path).flatMap((name) => sources(join(path, name)))
		: /\.(svelte|ts)$/.test(path) && !path.includes('.test.')
			? // POSIX separators, so the data-scale paths above also match on Windows.
				[path.replaceAll('\\', '/')]
			: [];

const withoutComments = (line: string) => line.replace(/\/\*.*?\*\/|\/\/.*$/g, '');

it('keeps every app-shell color in the base.css token block', () => {
	const css = readFileSync('src/routes/base.css', 'utf8');
	const tokens = css.match(/:root[^{]*\{[^}]*--color-bg[^}]*\}/)?.[0] ?? '';
	expect(tokens, 'token block').not.toBe('');
	const outside = css
		.replace(tokens, '')
		.split(/\r?\n/)
		.filter((line) => literal.test(withoutComments(line)));
	expect(outside).toEqual([]);
});

it('takes every UI color from the tokens, except for data scales', () => {
	const offenders = uiRoots.flatMap(sources).flatMap((file) =>
		readFileSync(file, 'utf8')
			.split(/\r?\n/)
			.map((line, index) => ({ line: withoutComments(line), index }))
			.filter(({ line }) => literal.test(line) && !dataScales[file]?.test(line))
			.map(({ index }) => `${file}:${index + 1}`)
	);
	expect(offenders).toEqual([]);
});
