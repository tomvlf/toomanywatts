// SPDX-License-Identifier: Apache-2.0
/** The cockpit's icons, as path data so components render them as SVG without `{@html}`. */

export type IconShape =
	/** A line, or a filled shape. */
	| Readonly<{ d: string; fill?: boolean; width?: number }>
	/** A circle: the middle and the radius. */
	| Readonly<{ circle: readonly [number, number, number] }>;

/** The drawings by name. */
export const ICONS = {
	play: [{ d: 'M8 5v14l11-7z', fill: true }],
	pause: [{ d: 'M8 5v14M16 5v14', width: 4 }],
	skip: [{ d: 'M6 5v14l9-7zM18 5v14' }],
	back: [{ d: 'M18 5v14l-9-7zM6 5v14' }],
	plus: [{ d: 'M12 5v14M5 12h14' }],
	minus: [{ d: 'M5 12h14' }],
	close: [{ d: 'M6 6l12 12M18 6L6 18' }],
	check: [{ d: 'M5 12.5l4.5 4.5L19 7.5' }],
	tune: [{ d: 'M4 7h10M18 7h2M4 17h2M10 17h10' }, { circle: [16, 7, 2] }, { circle: [8, 17, 2] }],
	flag: [{ d: 'M6 21V4h12l-3 4 3 4H6' }],
	pin: [
		{ d: 'M12 21s-6.5-5.7-6.5-10.5a6.5 6.5 0 1 1 13 0C18.5 15.3 12 21 12 21z' },
		{ circle: [12, 10.5, 2.3] }
	]
} as const satisfies Record<string, readonly IconShape[]>;

/** The names of the drawings. */
export type IconName = keyof typeof ICONS;
