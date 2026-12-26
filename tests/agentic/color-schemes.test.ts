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
	['--color-text', '--color-action-soft', TEXT],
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
	// A chosen item is filled with ink; it stands on a surface or on the page.
	['--color-surface', '--color-text', TEXT],
	['--color-text', '--color-surface-sunken', TEXT],
	...['--color-surface', '--color-surface-sunken'].flatMap((bg): [string, string, number][] => [
		['--color-ok-strong', bg, TEXT],
		['--color-danger', bg, TEXT]
	]),
	['--color-warn-text', '--color-surface', TEXT],
	...['power', 'hr', 'speed', 'cadence', 'elevation'].map((name): [string, string, number] => [
		`--color-sheet-${name}`,
		'--color-surface',
		MARK
	]),
	['--color-text', '--color-sheet-casing', TEXT],
	['--color-text', '--color-sheet-land-1', TEXT],
	['--color-text', '--color-sheet-land-5', TEXT],
	['--color-sidebar-link', '--color-sidebar', TEXT],
	['--color-sidebar-muted', '--color-sidebar', TEXT],
	['--color-sidebar-strong', '--color-sidebar', TEXT],
	['--color-sidebar-active-text', '--color-sidebar-active-bg', TEXT],
	['--color-sidebar-link', '--color-sidebar-active-bg', TEXT],
	['--color-sidebar-focus', '--color-sidebar', MARK],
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
	// The Time machine "Sunny side": ink on the sunlit dunes, road text on the shade, the badges.
	['--time-ink', '--time-sky', TEXT],
	['--time-ink', '--time-sun', TEXT],
	['--time-ink', '--time-far', TEXT],
	['--time-ink', '--time-near', TEXT],
	['--time-ink', '--time-dune', TEXT],
	['--time-road', '--time-shade', TEXT],
	['--time-road', '--time-fold', TEXT],
	['--time-ink', '--poster-paper', TEXT],
	['--poster-paper', '--time-ink', TEXT],
	// Your body: each figure's ink on its sky, circle and floor, and on the white labels.
	['--body-man-ink', '--body-man-sky', TEXT],
	['--body-man-ink', '--body-man-far', TEXT],
	['--body-man-ink', '--body-man-floor', TEXT],
	['--body-woman-ink', '--body-woman-sky', TEXT],
	['--body-woman-ink', '--body-woman-far', TEXT],
	['--body-woman-ink', '--body-woman-floor', TEXT],
	['--body-man-ink', '--poster-paper', TEXT],
	['--body-woman-ink', '--poster-paper', TEXT],
	// Activities page "Blocks and rail": sport colors on the surface, ink on each sport color.
	['--color-activities-ride', '--color-surface', MARK],
	['--color-activities-run', '--color-surface', MARK],
	['--color-activities-other', '--color-surface', MARK],
	['--color-activities-ink', '--color-activities-ride', TEXT],
	['--color-activities-ink', '--color-activities-run', TEXT],
	['--color-activities-ink', '--color-activities-other', TEXT],
	['--color-surface', '--color-text-strong', TEXT],
	// The climbs map: marks and names on land, and best times in the list.
	['--color-climbs-ridden', '--color-surface', TEXT],
	['--color-climbs-ridden', '--color-climbs-land', TEXT],
	['--color-climbs-open', '--color-climbs-land', MARK],
	['--color-climbs-town', '--color-climbs-land', TEXT],
	['--color-text', '--color-climbs-land', TEXT],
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
		`--night-zone-${n || 'none'}`,
		'--color-record-vinyl',
		MARK
	]),
	...[1, 2, 3, 4].map((n): [string, string, number] => [
		`--color-record-road-${n}`,
		'--color-record-vinyl',
		MARK
	]),
	['--color-record-mark', '--color-record-vinyl', MARK],
	// Effort: the bars of Calendar, Coach and Home, on a page and on a card.
	...['easy', 'hard', 'other'].map((kind): [string, string, number] => [
		'--color-effort-on',
		`--color-effort-${kind}`,
		TEXT
	]),
	['--color-effort-on-long', '--color-effort-long', TEXT],
	...['--color-bg', '--color-surface'].flatMap((bg): [string, string, number][] => [
		['--color-control-border', bg, MARK],
		...['easy', 'long', 'hard', 'other'].map((kind): [string, string, number] => [
			`--color-effort-${kind}`,
			bg,
			MARK
		]),
		// Zones: every drawing of a workout. Yellow cannot reach 3:1 on white and stay yellow;
		// a step's height says its effort too.
		...['none', 1, 2, 3, 5, 6, 7].map((zone): [string, string, number] => [
			`--color-zone-${zone}`,
			bg,
			MARK
		])
	])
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
		// MonthBars.svelte: the chosen day, the same over the page.
		const failures = ['--color-surface', '--color-bg']
			.flatMap((ground) => {
				const tint = blend(tokens[ground]!, tokens['--action']!, 0.12);
				return ['--color-text', '--color-muted'].map((fg) => ({
					fg,
					ratio: contrast(tokens[fg]!, tint)
				}));
			})
			.filter(({ ratio }) => ratio < TEXT)
			.map(({ fg, ratio }) => `${fg} on today: ${ratio.toFixed(2)} < ${TEXT}`);
		expect(failures).toEqual([]);
	});

	it.each(schemes)('%s keeps every goal poster readable, also as an accent', (scheme) => {
		const tokens = palette(scheme);
		const surface = tokens['--color-surface']!;
		const dark = luminance(surface) < 0.2;
		expect(posters).toHaveLength(10);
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
		// MonthBars.svelte: planned bars are color-mix(in srgb, kind 34%, page), days of other
		// months 38% (done) and 14% (planned); their labels take the page's ink.
		const tokens = palette(scheme);
		const surface = tokens['--color-bg']!;
		const ink = tokens['--color-text']!;
		const failures = ['easy', 'long', 'hard', 'other'].flatMap((kind) =>
			[0.14, 0.34, 0.38]
				.map((mix) => {
					const ratio = contrast(ink, blend(surface, tokens[`--color-effort-${kind}`]!, mix));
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
