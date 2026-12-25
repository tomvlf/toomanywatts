// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLOR_SCHEME_CHOICES } from '../../src/lib/contexts/app-shell/domain/color-scheme';
import { darken, nightSteps, type Channels } from '../../src/lib/contexts/analysis/ui/map/night';

type Tokens = Record<string, string>;

/** Every `selector { --token: value; }` rule, with the schemes its selector names. */
function rules(css: string) {
	return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)].map(
		([, selector, body]) => ({
			schemes: [...selector!.matchAll(/\[data-color-scheme='([a-z]+)'\]/g)].map((m) => m[1]!),
			tokens: Object.fromEntries(
				[...body!.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()])
			) as Tokens
		})
	);
}

const base = rules(readFileSync('src/routes/base.css', 'utf8')).find((rule) =>
	rule.schemes.includes('brand')
)!;
const schemeRules = rules(readFileSync('src/routes/schemes.css', 'utf8'));
const schemes = COLOR_SCHEME_CHOICES.filter((choice) => choice !== 'system');
/** A scheme's tokens as the browser resolves them: a token may point at another one. */
const palette = (scheme: string): Tokens => {
	const tokens: Tokens = Object.assign(
		{},
		base.tokens,
		...schemeRules.filter((rule) => rule.schemes.includes(scheme)).map((rule) => rule.tokens)
	);
	const resolve = (value: string, depth = 0): string => {
		const name = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
		if (!name) return value;
		if (depth > 4 || !(name in tokens)) throw new Error(`cannot resolve ${value}`);
		return resolve(tokens[name]!, depth + 1);
	};
	return Object.fromEntries(Object.entries(tokens).map(([name, value]) => [name, resolve(value)]));
};

function luminance(hex: string) {
	const match = /^#([0-9a-f]{6})$/i.exec(hex);
	if (!match) throw new Error(`not a #rrggbb color: ${hex}`);
	const channel = (i: number) => {
		const c = parseInt(match[1]!.slice(i, i + 2), 16) / 255;
		return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}
/** `top` painted over `bottom` at `alpha`, as the motif sits over the page background. */
const blend = (bottom: string, top: string, alpha: number) =>
	'#' +
	[1, 3, 5]
		.map((i) => {
			const [b, t] = [bottom, top].map((hex) => parseInt(hex.slice(i, i + 2), 16));
			return Math.round(b! * (1 - alpha) + t! * alpha)
				.toString(16)
				.padStart(2, '0');
		})
		.join('');
const contrast = (a: string, b: string) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi! + 0.05) / (lo! + 0.05);
};

/** [foreground, background, minimum]: 4.5 for text, 3 for focus, controls and chart marks. */
const TEXT = 4.5;
const MARK = 3;
const pairs: [string, string, number][] = [
	...['--color-bg', '--color-surface', '--color-surface-sunken', '--color-surface-raised'].flatMap(
		(bg): [string, string, number][] => [
			['--color-text', bg, TEXT],
			['--color-muted', bg, TEXT],
			['--action', bg, TEXT],
			['--color-focus', bg, MARK]
		]
	),
	['--color-text-strong', '--color-surface', TEXT],
	['--color-chart-ink', '--color-surface', TEXT],
	['--color-danger', '--color-surface', TEXT],
	['--color-control-border', '--color-surface', MARK],
	['--color-on-action', '--action', TEXT],
	['--color-on-action', '--color-ok', TEXT],
	['--color-on-action', '--color-neutral-fill', TEXT],
	['--color-action-strong', '--color-action-soft', TEXT],
	['--color-ok-strong', '--color-ok-soft', TEXT],
	['--color-warn-text', '--color-warn-soft', TEXT],
	['--color-warn-text', '--color-warn-tint', TEXT],
	['--color-neutral-text', '--color-neutral-soft', TEXT],
	['--color-warn', '--color-surface', MARK],
	['--color-warn-border', '--color-surface', MARK],
	['--color-ok', '--color-surface', MARK],
	['--color-target-line', '--color-surface', MARK],
	['--color-actual-line', '--color-surface', MARK],
	['--color-highlight', '--color-surface', MARK],
	...[1, 2, 3, 4, 5].map((n): [string, string, number] => [
		`--color-series-${n}`,
		'--color-surface',
		MARK
	]),
	...[1, 2, 3, 4].map((n): [string, string, number] => [
		`--color-heat-${n}`,
		'--color-surface',
		MARK
	]),
	...[1, 2, 3, 4, 5, 6].flatMap((n): [string, string, number][] => [
		[`--color-grade-${n}`, '--color-bg', MARK],
		[`--color-grade-${n}`, '--color-surface', MARK]
	]),
	['--color-chart-ink', '--color-bg', TEXT],
	['--color-heat-ink-low', '--color-heat-0', TEXT],
	['--color-heat-ink-mid', '--color-heat-1', TEXT],
	...[2, 3, 4].map((n): [string, string, number] => [
		'--color-heat-ink-high',
		`--color-heat-${n}`,
		TEXT
	]),
	['--color-sheet-surface', '--color-sheet-ink', TEXT],
	...['--color-sheet-surface', '--color-sheet-soft'].flatMap((bg): [string, string, number][] => [
		['--color-sheet-ink', bg, TEXT],
		['--color-sheet-muted', bg, TEXT],
		['--color-sheet-good', bg, TEXT],
		['--color-sheet-bad', bg, TEXT]
	]),
	...['power', 'hr', 'speed', 'cadence', 'elevation'].map((name): [string, string, number] => [
		`--color-sheet-${name}`,
		'--color-sheet-surface',
		MARK
	]),
	['--color-sheet-ink', '--color-sheet-stage', TEXT],
	['--color-sheet-muted', '--color-sheet-stage', TEXT],
	['--color-sheet-ink', '--color-sheet-casing', TEXT],
	['--color-sheet-ink', '--color-sheet-land-1', TEXT],
	['--color-sheet-ink', '--color-sheet-land-5', TEXT],
	...['--color-library-surface', '--color-library-soft'].flatMap(
		(bg): [string, string, number][] => [
			['--color-library-text', bg, TEXT],
			['--color-library-muted', bg, TEXT],
			['--color-library-focus', bg, MARK]
		]
	),
	['--color-library-on-ink', '--color-library-ink', TEXT],
	['--color-sidebar-link', '--color-sidebar', TEXT],
	['--color-sidebar-muted', '--color-sidebar', TEXT],
	['--color-sidebar-strong', '--color-sidebar', TEXT],
	['--color-sidebar-active-text', '--color-sidebar-active-bg', TEXT],
	['--color-sidebar-link', '--color-sidebar-active-bg', TEXT],
	['--color-sidebar-focus', '--color-sidebar', MARK],
	['--color-brand-text', '--color-brand-bg', TEXT],
	['--color-brand-danger', '--color-brand-bg', TEXT],
	['--color-brand-on-accent', '--color-brand-accent', TEXT],
	['--poster-ink', '--poster-paper', TEXT],
	// The Athlete bottle hero: ink text over the hero and the scene, the drink on the glass.
	['--athlete-ink', '--athlete-hero-ride', TEXT],
	['--athlete-ink', '--athlete-hero-run', TEXT],
	['--athlete-ink', '--athlete-ride-hill', TEXT],
	['--athlete-ink', '--athlete-ride-ground', TEXT],
	['--athlete-ink', '--athlete-ride-road', TEXT],
	['--athlete-ink', '--athlete-run-sky', TEXT],
	['--athlete-ink', '--athlete-run-ground', TEXT],
	['--athlete-ink', '--athlete-run-track', TEXT],
	['--athlete-drink', '--athlete-glass', MARK],
	// The Time machine: today, the other day, the names between them, and words on the zones.
	['--time-now-ink', '--time-now', TEXT],
	['--time-then-ink', '--time-then', TEXT],
	...[1, 2, 3, 4, 5].map((n): [string, string, number] => [
		'--time-band-ink',
		`--color-zone-${n}`,
		TEXT
	]),
	...[6, 7].map((n): [string, string, number] => [
		'--time-band-ink-light',
		`--color-zone-${n}`,
		TEXT
	]),
	['--time-band-ink', '--time-band-ink-light', TEXT],
	['--time-band-ink', '--poster-paper', TEXT],
	// The heatmap: words and marks on every tone of the drawn land, the strip and the buttons.
	...[1, 2, 3, 4].flatMap((n): [string, string, number][] => [
		['--heatmap-ink', `--heatmap-land-${n}`, TEXT],
		['--heatmap-new', `--heatmap-land-${n}`, TEXT],
		...[1, 2, 3, 4].map((heat): [string, string, number] => [
			`--heatmap-heat-${heat}`,
			`--heatmap-land-${n}`,
			MARK
		])
	]),
	['--heatmap-ink', '--heatmap-tool', TEXT],
	['--heatmap-year', '--heatmap-strip', TEXT],
	['--heatmap-strip', '--heatmap-play', TEXT],
	['--heatmap-play', '--heatmap-tool', MARK],
	...['play', 'new', 'later'].map((mark): [string, string, number] => [
		`--heatmap-${mark}`,
		'--heatmap-strip',
		MARK
	]),
	// The record cockpit: one dark palette in every scheme, so these pairs are the same
	// everywhere. Ink is the text on the page, the panels, the keys and the label colors.
	...[
		'--color-record-bg',
		'--color-record-panel',
		'--color-record-soft',
		'--color-record-key',
		'--color-record-key-down',
		'--color-record-on',
		'--color-record-under',
		'--color-record-over'
	].map((bg): [string, string, number] => ['--color-record-ink', bg, TEXT]),
	['--color-record-muted', '--color-record-bg', TEXT],
	['--color-record-muted', '--color-record-panel', TEXT],
	['--color-record-bg', '--color-record-ink', TEXT],
	['--color-record-bad', '--color-record-soft', TEXT],
	['--color-record-bad', '--color-record-panel', TEXT],
	...Array.from({ length: 8 }, (_, n): [string, string, number] => [
		`--color-record-zone-${n}`,
		'--color-record-vinyl',
		MARK
	]),
	...[1, 2, 3, 4].map((n): [string, string, number] => [
		`--color-record-road-${n}`,
		'--color-record-vinyl',
		MARK
	]),
	['--color-record-mark', '--color-record-vinyl', MARK],
	// Month and day (/calendar): the page's own palette, light in base.css, dark in the shared block.
	...['--color-calendar-surface', '--color-calendar-selected'].flatMap(
		(bg): [string, string, number][] => [
			['--color-calendar-ink', bg, TEXT],
			['--color-calendar-muted', bg, TEXT]
		]
	),
	['--color-calendar-warn', '--color-calendar-surface', TEXT],
	...['--color-calendar-easy', '--color-calendar-hard', '--color-calendar-other'].map(
		(bg): [string, string, number] => ['--color-calendar-on-bar', bg, TEXT]
	),
	['--color-calendar-on-long', '--color-calendar-long', TEXT],
	['--color-calendar-card-ink', '--color-calendar-card', TEXT],
	['--color-calendar-card-muted', '--color-calendar-card', TEXT],
	['--color-calendar-card-ink', '--color-calendar-card-tool', TEXT],
	...[
		'--color-calendar-easy',
		'--color-calendar-long',
		'--color-calendar-hard',
		'--color-calendar-other',
		'--color-calendar-line',
		'--color-calendar-focus'
	].map((fg): [string, string, number] => [fg, '--color-calendar-surface', MARK]),
	...[
		'--color-calendar-easy',
		'--color-calendar-hard',
		'--color-calendar-card-long',
		'--color-calendar-card-other',
		'--color-calendar-card-focus'
	].map((fg): [string, string, number] => [fg, '--color-calendar-card', MARK])
];

/** The goal posters: every `--poster-<name>-sky` names one. */
const posters = Object.keys(base.tokens).flatMap((token) =>
	[...token.matchAll(/^--poster-(\w+)-sky$/g)].map((match) => match[1]!)
);

describe('color schemes', () => {
	it('defines a stylesheet block for every scheme the domain offers, and no others', () => {
		const styled = new Set(schemeRules.flatMap((rule) => rule.schemes));
		expect([...styled].sort()).toEqual(schemes.filter((s) => s !== 'brand').sort());
	});

	it('overrides only tokens that base.css defines', () => {
		const unknown = schemeRules.flatMap((rule) =>
			Object.keys(rule.tokens).filter((token) => !(token in base.tokens))
		);
		expect(unknown).toEqual([]);
	});

	it.each(schemes)('%s keeps page text AA over the background motif at full strength', (scheme) => {
		const tokens = palette(scheme);
		const alpha = Number(tokens['--motif-opacity']);
		expect(alpha).toBeGreaterThan(0);
		expect(alpha).toBeLessThanOrEqual(0.12);
		const ground = blend(tokens['--color-bg']!, tokens['--color-motif']!, alpha);
		const failures = ['--color-text', '--color-muted', '--action']
			.map((fg) => ({ fg, ratio: contrast(tokens[fg]!, ground) }))
			.filter(({ ratio }) => ratio < TEXT)
			.map(({ fg, ratio }) => `${fg} over the motif: ${ratio.toFixed(2)} < ${TEXT}`);
		expect(failures).toEqual([]);
	});

	it.each(schemes)('%s keeps text readable on the tint of today in the week strip', (scheme) => {
		const tokens = palette(scheme);
		// WeekStrip.svelte: color-mix(in srgb, var(--action) 12%, var(--color-surface)).
		const tint = blend(tokens['--color-surface']!, tokens['--action']!, 0.12);
		const failures = ['--color-text', '--color-muted']
			.map((fg) => ({ fg, ratio: contrast(tokens[fg]!, tint) }))
			.filter(({ ratio }) => ratio < TEXT)
			.map(({ fg, ratio }) => `${fg} on today: ${ratio.toFixed(2)} < ${TEXT}`);
		expect(failures).toEqual([]);
	});

	it.each(schemes)('%s keeps every goal poster readable, also as an accent', (scheme) => {
		const tokens = palette(scheme);
		const surface = tokens['--color-surface']!;
		const dark = luminance(surface) < 0.2;
		expect(posters).toHaveLength(9);
		const failures = posters
			.flatMap((name): [string, string, number][] => {
				const [sky, ink, deep, glow] = ['sky', 'ink', 'ground-3', 'glow'].map(
					(role) => tokens[`--poster-${name}-${role}`]!
				) as [string, string, string, string];
				const paper = tokens['--poster-paper']!;
				return [
					[ink, sky, TEXT],
					// Phase names stand on the deepest ground in every scheme.
					[paper, deep, TEXT],
					...((dark
						? [
								[glow, surface, MARK],
								[tokens['--poster-ink']!, glow, TEXT]
							]
						: [[deep, surface, MARK]]) as [string, string, number][])
				];
			})
			.map(([fg, bg, min]) => ({ fg, bg, min, ratio: contrast(fg, bg) }))
			.filter(({ ratio, min }) => ratio < min);
		expect(failures).toEqual([]);
	});

	it('keeps the words on every place of the Time machine readable', () => {
		const { tokens } = base;
		const places = Object.keys(tokens).flatMap((token) =>
			[...token.matchAll(/^--poster-(\w+)-sky-1$/g)].map((match) => match[1]!)
		);
		expect(places).toHaveLength(9);
		const failures = places
			.flatMap((name): [string, string, string][] => {
				const [sky, low, ink, front] = ['sky-1', 'sky-2', 'ink', 'front'].map(
					(role) => tokens[`--poster-${name}-${role}`]!
				) as [string, string, string, string];
				const paper = tokens['--poster-paper']!;
				return [
					[`${name} name`, ink, sky],
					// In the lowest picture the words reach a third of the way into the gradient.
					[`${name} line`, ink, blend(sky, low, 0.33)],
					// RoadView.svelte: an unchosen place is paper on color-mix(paper 12%, front).
					[`${name} choice`, paper, blend(front, paper, 0.12)]
				];
			})
			.map(([what, fg, bg]) => ({ what, ratio: contrast(fg, bg) }))
			.filter(({ ratio }) => ratio < TEXT);
		expect(failures).toEqual([]);
	});

	it.each(schemes)('%s meets WCAG AA for text, controls and chart marks', (scheme) => {
		const tokens = palette(scheme);
		const failures = pairs
			.map(([fg, bg, min]) => ({ fg, bg, min, ratio: contrast(tokens[fg]!, tokens[bg]!) }))
			.filter(({ ratio, min }) => ratio < min)
			.map(({ fg, bg, min, ratio }) => `${fg} on ${bg}: ${ratio.toFixed(2)} < ${min}`);
		expect(failures).toEqual([]);
	});

	it.each(schemes)('%s keeps the calendar bar labels readable on every mix', (scheme) => {
		// MonthBars.svelte: planned bars are color-mix(in srgb, kind 34%, surface), days of other
		// months 45% (done) and 14% (planned); their labels take the page's ink.
		const tokens = palette(scheme);
		const surface = tokens['--color-calendar-surface']!;
		const ink = tokens['--color-calendar-ink']!;
		const failures = ['easy', 'long', 'hard', 'other'].flatMap((kind) =>
			[0.14, 0.34, 0.45]
				.map((mix) => {
					const ratio = contrast(ink, blend(surface, tokens[`--color-calendar-${kind}`]!, mix));
					return ratio < TEXT ? `${kind} at ${mix}: ${ratio.toFixed(2)} < ${TEXT}` : null;
				})
				.filter((failure) => failure !== null)
		);
		expect(failures).toEqual([]);
	});

	// Area colors of the standard OpenStreetMap style (openstreetmap-carto), light ones first.
	it.each([
		['land', '#f2efe9'],
		['a town', '#e0dfdf'],
		['grass', '#cdebb0'],
		['the sea', '#aad3df'],
		['a trunk road', '#f9b29c'],
		['a forest', '#add19e'],
		['a motorway', '#e892a2']
	])('keeps every road of the heatmap visible over %s on a map at night', (_, day) => {
		const tokens = palette('brand');
		const channels = (hex: string) =>
			[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Channels;
		const pixel = new Uint8ClampedArray([...channels(day), 255]);
		darken(
			pixel,
			nightSteps({
				ground: channels(tokens['--heatmap-night-ground']!),
				names: channels(tokens['--heatmap-night-names']!)
			})
		);
		const ground =
			'#' + [...pixel.slice(0, 3)].map((c) => c.toString(16).padStart(2, '0')).join('');
		for (const road of ['heat-1', 'heat-2', 'heat-3', 'heat-4', 'new'])
			expect(contrast(tokens[`--heatmap-${road}`]!, ground), road).toBeGreaterThanOrEqual(MARK);
	});
});
