// SPDX-License-Identifier: Apache-2.0
/**
 * The record's colours, resolved from the CSS tokens once per mount (canvas cannot read custom
 * properties), and turned into the paint `drawRecord` takes.
 */

import type { RecordPaint, Rgb } from './record';

/** The tokens the record draws with, as `cssColors` names them. */
export const RECORD_TOKENS = {
	vinyl: '--color-record-vinyl',
	fine: '--color-record-fine',
	hub: '--color-record-panel',
	mark: '--color-record-mark',
	land: '--color-record-land',
	track: '--color-record-track',
	me: '--color-record-me',
	on: '--color-record-on',
	under: '--color-record-under',
	over: '--color-record-over',
	zone0: '--color-record-zone-0',
	zone1: '--color-record-zone-1',
	zone2: '--color-record-zone-2',
	zone3: '--color-record-zone-3',
	zone4: '--color-record-zone-4',
	zone5: '--color-record-zone-5',
	zone6: '--color-record-zone-6',
	zone7: '--color-record-zone-7',
	road1: '--color-record-road-1',
	road2: '--color-record-road-2',
	road3: '--color-record-road-3',
	road4: '--color-record-road-4'
} as const;

/** The resolved tokens, keyed as `RECORD_TOKENS`. */
export type RecordColors = Readonly<Record<keyof typeof RECORD_TOKENS, string>>;

/** A `#rgb` or `#rrggbb` color as channels; anything else falls back to black. */
export function parseRgb(color: string): Rgb {
	const hex = color.trim().replace(/^#/, '');
	if (/^[0-9a-fA-F]{3}$/.test(hex))
		return [
			parseInt(hex[0]! + hex[0]!, 16),
			parseInt(hex[1]! + hex[1]!, 16),
			parseInt(hex[2]! + hex[2]!, 16)
		];
	if (/^[0-9a-fA-F]{6}$/.test(hex))
		return [
			parseInt(hex.slice(0, 2), 16),
			parseInt(hex.slice(2, 4), 16),
			parseInt(hex.slice(4, 6), 16)
		];
	return [0, 0, 0];
}

/**
 * The paint for one disc. A workout disc's tones are the power zones; a course disc's are the
 * road's four steepness bands (its pieces never take tone 0, which stays the neutral zone).
 */
export function recordPaint(colors: RecordColors, road: boolean): RecordPaint {
	const zones = [
		colors.zone0,
		colors.zone1,
		colors.zone2,
		colors.zone3,
		colors.zone4,
		colors.zone5,
		colors.zone6,
		colors.zone7
	];
	return {
		tones: road ? [colors.zone0, colors.road1, colors.road2, colors.road3, colors.road4] : zones,
		vinyl: colors.vinyl,
		fine: colors.fine,
		hub: colors.hub,
		mark: colors.mark,
		map: { land: colors.land, track: colors.track, me: colors.me },
		labels: {
			on: parseRgb(colors.on),
			under: parseRgb(colors.under),
			over: parseRgb(colors.over)
		}
	};
}
