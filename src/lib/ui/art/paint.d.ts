// SPDX-License-Identifier: Apache-2.0
/** Anything you can paint on: a canvas on the page or one in a worker. */
export type Brush = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** One drawing to paint: its text, its box, the sizes to make, and what it calls currentColor. */
export type PaintJob = Readonly<{
	text: string;
	box: readonly [x: number, y: number, w: number, h: number];
	/** Screen pixels per unit of the drawing, one picture for each. */
	scales: readonly number[];
	color?: string;
	/** The drawing covers its whole box, so its picture needs no clear parts. */
	solid?: boolean;
}>;

/** A painted drawing: the box it turned out to fill, and a picture for each size. */
export type Painted = Readonly<{ box: PaintJob['box']; sizes: ImageBitmap[] }>;

/** One part of a drawing. */
export type ArtPart = Readonly<{
	name: string;
	has: Readonly<Record<string, string>>;
	parts: readonly ArtPart[];
}>;

/** The drawings of one scene that are painted once and after that only copied. */
export type Press = Readonly<{
	/** What has to be painted, as plain data for a worker. */
	jobs: readonly PaintJob[];
	/** The painted pictures have arrived, in the order of `jobs`. */
	fill: (pictures: readonly Painted[]) => void;
	add: (
		text: string,
		box: PaintJob['box'],
		most: number,
		color?: string
	) => (ctx: Brush, scale: number) => void;
	sheet: (
		text: string,
		box: PaintJob['box'],
		scale: number,
		solid?: boolean
	) => (ctx: Brush, dx?: number, dy?: number, from?: number, to?: number) => void;
}>;

/** Reading, painting and listing the drawings that go on a canvas. */
export const PAINT: Readonly<{
	read: (text: string) => Readonly<{ root: ArtPart; ids: ReadonlyMap<string, ArtPart> }>;
	/** Paints a drawing where the canvas stands now. */
	art: (ctx: Brush, text: string, color?: string) => void;
	press: () => Press;
}>;
