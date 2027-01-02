// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes the picture of the road to a goal: the land or the water, with you in the middle. What
 * looks the same at every place is painted once by the painter, away from the page. After that one
 * `draw` copies everything for the place where you are, so nothing can lag behind or jump.
 */
import { figureUrl, type Person } from '$lib/ui/art/figure-files';
import { MOVING, type MovingFigure } from '$lib/ui/art/moving.js';
import { PAINT, type Brush } from '$lib/ui/art/paint.js';
import { paintDrawings, readPicture } from '$lib/ui/art/painter';
import { isWaterGoal, waterGoalSport } from '$lib/ui/art/water-kinds';
import { POSTERS, type PosterId } from '../posters/poster';
import { goalPlace, spot, type RoadSeason, type RoadSize } from './road';
import type { StoneStop } from './stones';

/** What the picture depends on. */
export type RoadView = Readonly<{
	/** The poster of the goal. */
	art: PosterId;
	/** The sizes of the road. */
	size: RoadSize;
	/** The weeks of the plan. */
	season: RoadSeason;
	/** Whether the panel stands beside the road. */
	wide: boolean;
	/** Man or woman, as chosen on the Athlete page. */
	who: Person;
	/** The plan's first sport, for a goal that can be both, such as "Get fitter". */
	sport: string;
}>;

/** A picture that is ready to move. */
export type RoadPicture = Readonly<{
	/** Paints everything for a place on the road. */
	draw: (at: number) => void;
	/** How much wider than the road of a bike the signs of the weeks stand apart. */
	lane: number;
	/** Where the sign of the week under you stands: so far beside you, and so far below. */
	sign: Readonly<{ clear: number; below: number }>;
	/** Where you are on the page. */
	me: (at: number) => number;
	/** Where the sign of another week stands, when this picture decides that itself. */
	label: ((week: number, at: number) => StoneStop) | null;
	/** Gives the memory of its drawings back. */
	free: () => void;
}>;

/** A road without a picture, so the signs of the weeks still work when nothing can be painted. */
export const plainRoad = ({ size }: RoadView): RoadPicture => ({
	draw: () => undefined,
	lane: 2.15,
	sign: { clear: 12, below: 0 },
	me: (at) => spot(size, at, at).x,
	label: null,
	free: () => undefined
});

/** Who is on the road to this goal. */
export function onTheRoad(art: PosterId, sport: string): MovingFigure {
	const water = waterGoalSport(POSTERS[art].palette);
	if (water) return water === 'swim' ? 'swimmer' : 'rower';
	return sport === 'run' ? 'runner' : 'cyclist';
}

/** The frames that were read last: a road that only changes its size needs the same ones again. */
let kept: { name: string; sheets: Promise<ImageBitmap[]> } | null = null;
/** Reads the frames of a figure, also in half and in a quarter of their size for far away. */
function readFrames(figure: MovingFigure, who: Person): Promise<ImageBitmap[]> {
	const name = `moves-${figure}-${who}`;
	if (kept?.name !== name) kept = { name, sheets: readPicture(figureUrl(name), [1, 0.5, 0.25]) };
	const { sheets } = kept;
	// A file that could not be read is tried again next time.
	sheets.catch(() => (kept = null));
	return sheets;
}

/** Prepares the picture on `canvas`; `changed` is called when you appear in it. */
export async function paintRoad(
	canvas: HTMLCanvasElement,
	view: RoadView,
	changed: () => void
): Promise<RoadPicture> {
	const { art, size, season, wide, who, sport } = view;
	const goalId = POSTERS[art].palette;
	const figure = onTheRoad(art, sport);
	const scene = isWaterGoal(goalId)
		? (await import('$lib/ui/art/coach-water.js')).WATERROAD.scene
		: (await import('$lib/ui/art/coach-land.js')).LANDROAD.scene;
	const ctx = canvas.getContext('2d', { alpha: false })!;
	// More than two pixels for one of the page cannot be seen while it moves, and costs a phone dearly.
	const dpr = Math.min(devicePixelRatio || 1, 2);
	const press = PAINT.press();
	/** The frames of you; empty until they are read. */
	let sheets: readonly ImageBitmap[] = [];
	const made = scene(ctx, press, {
		goalId,
		size,
		dpr,
		spot: (place, at) => spot(size, place, at),
		goal: goalPlace(season),
		weeks: season.minutes,
		current: season.current,
		now: season.now,
		started: season.started,
		wide,
		figure,
		you: (brush: Brush, phase: number, scale: number) => {
			if (sheets.length) MOVING.frame(brush, figure, sheets, phase, scale);
		}
	});
	const pictures = await paintDrawings(press.jobs);
	press.fill(pictures);
	void readFrames(figure, who).then(
		(read) => {
			sheets = read;
			changed();
		},
		// Without the file the road is there and only you are missing.
		() => undefined
	);
	const [w, h] = [Math.round(size.w * dpr), Math.round(size.h * dpr)];
	return {
		draw: (at) => {
			// A new size empties the canvas, so it changes in the same step as the first drawing.
			if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
			made.draw(at);
			canvas.dataset.at = String(Math.round(at * 1000) / 1000);
		},
		lane: made.lane,
		sign: made.sign,
		me: (at) => made.spot(at, at).x,
		label: made.label,
		free: () => pictures.forEach(({ sizes }) => sizes.forEach((picture) => picture.close()))
	};
}
