// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { files } from './files';

/** docs/DESIGN.md "One frame, many pictures": what every page shares is defined once. */
const css = ['src/routes/base.css', 'src/routes/schemes.css'].map((file) => ({
	file,
	source: readFileSync(file, 'utf8')
}));
const code = files.map(({ file, code }) => ({ file, source: code }));
const using = (pattern: RegExp, from = [...css, ...code]) =>
	from.filter(({ source }) => pattern.test(source)).map(({ file }) => file);

it('has one typeface, set once', () => {
	expect(using(/@fontsource/)).toEqual(['src/routes/+layout.svelte']);
	expect(using(/font-family\s*:(?!\s*inherit)/)).toEqual([]);
	expect(using(/['"][A-Z][\w ]+ Variable['"]/)).toEqual(['src/routes/base.css']);
});

it('has one panel; only the full-screen live map of a ride is not a sheet', () => {
	expect(using(/<dialog\b/).sort()).toEqual([
		'src/lib/ui/Sheet.svelte',
		'src/routes/player/+page.svelte'
	]);
});

it('has one main button; the ride colors its own for the night', () => {
	expect(using(/^\s*\.go\s*\{[^}]*\b(background|border-radius|font-size)\b/m)).toEqual([
		'src/routes/base.css',
		'src/lib/contexts/riding/ui/record/PausePanel.svelte',
		'src/lib/contexts/riding/ui/record/RideFinish.svelte'
	]);
});

it('has no surfaces, ink or accent that belong to one page', () => {
	expect(
		using(/--color-(brand-|(library|calendar|sheet)-(surface|ink|muted|line|border|accent|stage))/)
	).toEqual([]);
});
