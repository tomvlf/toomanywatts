// SPDX-License-Identifier: Apache-2.0
// One ride looks and reads the same on every page: one way to write a date, a duration and a
// number, one effort scale and one set of zone colors.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
	.map((name) => join('src', name).replaceAll('\\', '/'))
	.filter((path) => /\.(svelte|ts|css)$/.test(path) && !path.includes('.test.'))
	.map((path) => ({ path, text: readFileSync(path, 'utf8') }));

const where = (pattern: RegExp, allowed: readonly string[] = []) =>
	files.flatMap(({ path, text }) =>
		allowed.includes(path)
			? []
			: text
					.split(/\r?\n/)
					.flatMap((line, index) => (pattern.test(line) ? [`${path}:${index + 1}`] : []))
	);

it('writes dates and numbers only through the shared formatters', () => {
	expect(
		where(
			/\.toLocale(?:Date|Time)?String\(|new Intl\.(?:DateTimeFormat|NumberFormat|PluralRules)\b/,
			[
				'src/lib/shared-kernel/format.ts',
				'src/lib/shared-kernel/locale.ts',
				// Reads the parts of a date in a time zone; it writes nothing a person sees.
				'src/lib/shared-kernel/calendar-core.ts'
			]
		)
	).toEqual([]);
});

it('names an effort in one place', () => {
	expect(
		where(/\b(?:hard|easy|allout): ?'(?:Hard|Easy|All out)'/, ['src/lib/shared-kernel/effort.ts'])
	).toEqual([]);
});

it('keeps zone colors in one set, with one lighter set for the night pages', () => {
	expect(where(/--(?!color-zone-|night-zone-)[\w-]*zone-(?:\d|none|sweet)\s*:/)).toEqual([]);
});

it('writes decimals on a screen with the chosen language’s own comma or point', () => {
	expect(
		files.flatMap(({ path, text }) =>
			/\/ui\/|\/routes\/|\.svelte$/.test(path) && text.includes('.toFixed(') ? [path] : []
		)
	).toEqual([]);
});
