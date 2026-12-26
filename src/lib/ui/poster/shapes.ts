// SPDX-License-Identifier: Apache-2.0

/**
 * Flat poster shapes as data. A drawing is a list of paths painted with `--poster-*` tokens
 * from base.css, so the art needs no image files, no literal colors and no injected markup.
 */

/** A poster color: the base.css token `--poster-<paint>`. */
export type Paint = string;

/** One shape of a drawing. */
export type Shape = Readonly<{
	/** The outline, in the notation of SVG drawings: move here, line to there, curve along. */
	d: string;
	/** The colour inside. */
	fill?: Paint;
	/** The colour of the line. */
	stroke?: Paint;
	/** The thickness of the line. */
	width?: number;
	/** The pattern of a dashed line. */
	dash?: string;
	/** A shift, turn or scaling of the whole shape. */
	transform?: string;
}>;

/** The CSS value of a paint; an absent one paints nothing. */
export const paint = (name?: Paint): string => (name ? `var(--poster-${name})` : 'none');

/** One decimal is below a device pixel at every size these are drawn. */
export const n = (value: number): string => String(Math.round(value * 10) / 10);

/** A filled shape. */
export const path = (d: string, fill: Paint): Shape => ({ d, fill });

/** The outline of an oval: its middle, and how far it reaches sideways and upwards. */
const oval = (x: number, y: number, rx: number, ry: number) =>
	`M${n(x - rx)} ${n(y)}a${n(rx)} ${n(ry)} 0 1 0 ${n(rx * 2)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-rx * 2)} 0z`;
/** A filled oval. */
export const ellipse = (x: number, y: number, rx: number, ry: number, fill: Paint): Shape =>
	path(oval(x, y, rx, ry), fill);
/** A filled circle. */
export const circle = (x: number, y: number, r: number, fill: Paint): Shape =>
	ellipse(x, y, r, r, fill);

/** The outline of a rectangle: its corner, width and height. */
const box = (x: number, y: number, w: number, h: number) =>
	`M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
/** A filled rectangle. */
export const rect = (x: number, y: number, w: number, h: number, fill: Paint): Shape =>
	path(box(x, y, w, h), fill);
/** A bar with round ends, such as a glint on water. */
export const bar = (x: number, y: number, w: number, h: number, fill: Paint): Shape => {
	const r = Math.min(h, w) / 2;
	return path(
		`M${n(x + r)} ${n(y)}h${n(w - 2 * r)}a${n(r)} ${n(r)} 0 0 1 0 ${n(2 * r)}h${n(2 * r - w)}a${n(r)} ${n(r)} 0 0 1 0 ${n(-2 * r)}z`,
		fill
	);
};

/** `count` things in a row, joined; a fractional count rounds up so a row always fills its width. */
export const row = <T>(count: number, make: (index: number) => T | readonly T[]): T[] =>
	Array.from({ length: Math.ceil(count) }, (_, index) => make(index)).flat() as T[];

/** A steady spread of values in 0..1, so a landscape looks the same on every draw. */
export const mix = (index: number, k = 53): number => ((index * k + 17) % 97) / 97;

/** A pine tree standing on a point, `h` high. */
export const pine = (x: number, y: number, h: number, fill: Paint): Shape =>
	path(
		`M${n(x)} ${n(y - h)}l${n(h * 0.2)} ${n(h * 0.4)}h${n(-h * 0.09)}l${n(h * 0.17)} ${n(h * 0.32)}h${n(-h * 0.1)}l${n(h * 0.13)} ${n(h * 0.3)}h${n(-h * 0.62)}l${n(h * 0.13)} ${n(-h * 0.3)}h${n(-h * 0.1)}l${n(h * 0.17)} ${n(-h * 0.32)}h${n(-h * 0.09)}z`,
		fill
	);
/** A tall, narrow tree standing on a point, `h` high. */
export const poplar = (x: number, y: number, h: number, fill: Paint): Shape =>
	ellipse(x, y - h / 2, h * 0.13, h / 2, fill);
