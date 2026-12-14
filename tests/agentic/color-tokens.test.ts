// SPDX-License-Identifier: Apache-2.0
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/** Literal colors: hex, rgb()/hsl() functions and the named colors used before tokens existed. */
const literal =
	/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(|:\s*(?:white|black)\b|solid (?:white|black)\b/i;

/** Folders and files whose colors all come from the base.css tokens. Extend as contexts migrate. */
const migrated = [
	'src/lib/contexts/analysis/ui',
	'src/lib/contexts/coaching/ui',
	'src/lib/contexts/riding/ui',
	'src/lib/contexts/ai-chat/ui',
	'src/lib/contexts/workouts/ui',
	'src/routes/coach',
	'src/routes/player',
	'src/routes/chat',
	'src/routes/workouts',
	'src/routes/workout',
	'src/routes/library',
	'src/routes/editor'
];

/**
 * Data scales keep fixed colors because the color is the data: climb grade and category
 * colors, the perceptual heatmap ramp, training-zone hues, and the climb profile drawn on a
 * fixed dark panel.
 */
const dataScales: Record<string, RegExp> = {
	'src/lib/contexts/analysis/ui/climbs/palette.ts': /./,
	'src/lib/contexts/workouts/ui/viz/palette.ts': /./,
	'src/lib/contexts/analysis/ui/heatmap/HeatmapMap.svelte': /^\s*[\d.]+: '#[0-9a-f]{6}',?$/i,
	'src/lib/contexts/analysis/ui/climbs/ClimbProfile.svelte': /const DARK = /
};

const sources = (path: string): string[] =>
	statSync(path).isDirectory()
		? readdirSync(path).flatMap((name) => sources(join(path, name)))
		: /\.(svelte|ts)$/.test(path) && !path.includes('.test.')
			? [path]
			: [];

const withoutComments = (line: string) => line.replace(/\/\*.*?\*\/|\/\/.*$/g, '');

it('keeps every app-shell color in the base.css token block', () => {
	const css = readFileSync('src/routes/base.css', 'utf8');
	const tokens = css.match(/:root\s*\{[^}]*--color-[^}]*\}/)?.[0] ?? '';
	expect(tokens, 'token block').not.toBe('');
	const outside = css
		.replace(tokens, '')
		.split('\n')
		.filter((line) => literal.test(withoutComments(line)));
	expect(outside).toEqual([]);
});

it('takes migrated UI colors from the tokens, except for data scales', () => {
	const offenders = migrated.flatMap(sources).flatMap((file) =>
		readFileSync(file, 'utf8')
			.split('\n')
			.map((line, index) => ({ line: withoutComments(line), index }))
			.filter(({ line }) => literal.test(line) && !dataScales[file]?.test(line))
			.map(({ index }) => `${file}:${index + 1}`)
	);
	expect(offenders).toEqual([]);
});
