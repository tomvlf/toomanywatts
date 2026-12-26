// SPDX-License-Identifier: Apache-2.0
/**
 * Color scheme: the palette the whole interface draws with. "system" follows the device's
 * light or dark preference; every other choice is a fixed palette. The list is closed so a
 * stored value can only ever select a palette the stylesheet defines. "brand" is the base
 * palette in base.css; the others override its tokens in schemes.css.
 */
export const COLOR_SCHEME_CHOICES = [
	'system',
	'brand',
	'sage',
	'paper',
	'slate',
	'charcoal',
	'dusk',
	'volt',
	'graphite',
	'plum'
] as const;
/** A colour scheme the athlete can pick, or `system`. */
export type ColorSchemeChoice = (typeof COLOR_SCHEME_CHOICES)[number];
/** A colour scheme the app actually draws with. */
export type ColorScheme = Exclude<ColorSchemeChoice, 'system'>;

/** Follow the device preference until the athlete picks a scheme. */
export const DEFAULT_COLOR_SCHEME: ColorSchemeChoice = 'system';
/** What "system" draws with for a light and for a dark device preference. */
export const SYSTEM_COLOR_SCHEMES = { light: 'sage', dark: 'slate' } as const satisfies Record<
	'light' | 'dark',
	ColorScheme
>;
/** The colour schemes with a light background; all others are dark. */
const LIGHT_SCHEMES: readonly ColorScheme[] = ['brand', 'sage', 'paper'];

/** Whether a stored value is a known scheme choice. */
export const isColorSchemeChoice = (value: unknown): value is ColorSchemeChoice =>
	typeof value === 'string' && (COLOR_SCHEME_CHOICES as readonly string[]).includes(value);

/** Whether a scheme has a dark background. */
export const isDarkScheme = (scheme: ColorScheme) => !LIGHT_SCHEMES.includes(scheme);

/** The palette to draw with, given the device preference for "system". */
export const resolveColorScheme = (choice: ColorSchemeChoice, prefersDark: boolean): ColorScheme =>
	choice === 'system' ? SYSTEM_COLOR_SCHEMES[prefersDark ? 'dark' : 'light'] : choice;
