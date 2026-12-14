// SPDX-License-Identifier: Apache-2.0
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { expect, it } from 'vitest';

const dir = 'src/lib/contexts/analysis/ui';
const literal =
	/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(|:\s*(?:white|black)\b|solid (?:white|black)\b/i;
/**
 * Data scales keep fixed colors because the color is the data: climb grade and category
 * colors, the perceptual heatmap ramp, and the climb profile drawn on a fixed dark panel.
 */
const dataScales: Record<string, RegExp> = {
	'climbs/palette.ts': /./,
	'heatmap/HeatmapMap.svelte': /^\s*[\d.]+: '#[0-9a-f]{6}',?$/i,
	'climbs/ClimbProfile.svelte': /const DARK = /
};

const files = (path: string): string[] =>
	readdirSync(path, { withFileTypes: true }).flatMap((entry) =>
		entry.isDirectory()
			? files(join(path, entry.name))
			: /\.(svelte|ts)$/.test(entry.name) && !entry.name.includes('.test.')
				? [join(path, entry.name)]
				: []
	);

it('takes analysis UI colors from the base.css tokens, except for data scales', () => {
	const offenders = files(dir).flatMap((file) => {
		const name = relative(dir, file);
		return readFileSync(file, 'utf8')
			.split('\n')
			.map((line, index) => ({ line: line.replace(/\/\*.*?\*\/|\/\/.*$/g, ''), index }))
			.filter(({ line }) => literal.test(line) && !dataScales[name]?.test(line))
			.map(({ index }) => `${name}:${index + 1}`);
	});
	expect(offenders).toEqual([]);
});
