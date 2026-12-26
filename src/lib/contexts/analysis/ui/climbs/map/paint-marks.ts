// SPDX-License-Identifier: Apache-2.0
/**
 * @file Draws the climbs on the map: a dot, the road, and the name when there is room.
 */

import type { AtlasArea, AtlasClimb, AtlasGround } from '../../../application/dto';
import type { MapSize, MapView } from '../../map/viewport';
import { areaNames, labelRoom, NAMES_SCALE, onScreen, placeMarks, type Mark } from './marks';
import { nameOf } from './words';

/** The colors of the climbs. */
export type MarkColours = Readonly<{
	/** A climb the athlete rode. */
	ridden: string;
	/** A climb the athlete did not ride yet. */
	open: string;
	/** The land. */
	land: string;
	/** The edge around words, so they can be read on the map. */
	halo: string;
	/** The words. */
	ink: string;
	/** The names of towns. */
	town: string;
}>;

/** From here on the map shows the names of towns. */
const TOWNS_SCALE = 40_000;
/** The radius of a dot, in pixels. */
const DOT = 7;
/** The radius of a small dot, in pixels. */
const SPECK = 2.5;

/** One dot or speck, drawn once and stamped for every climb. */
function stamp(radius: number, fill: string, edge: string | null, density: number) {
	const side = Math.ceil((radius + 2) * 2);
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = side * density;
	const pen = canvas.getContext('2d');
	if (pen) {
		pen.scale(density, density);
		pen.arc(side / 2, side / 2, radius, 0, 7);
		pen.fillStyle = fill;
		pen.fill();
		if (edge) {
			pen.strokeStyle = edge;
			pen.lineWidth = 2.5;
			pen.stroke();
		}
	}
	return { canvas, side };
}

/** Climbs, their names, and the areas or towns to find them by. */
export function marksPainter(
	/** Heaviest first (`byWeight`). */
	climbs: readonly AtlasClimb[],
	areas: readonly AtlasArea[],
	towns: AtlasGround['towns'],
	colours: MarkColours,
	font: string,
	density: number
) {
	const names = areaNames(areas, climbs);
	const dots = {
		ridden: stamp(DOT, colours.ridden, colours.halo, density),
		open: stamp(DOT, colours.halo, colours.open, density),
		riddenChosen: stamp(DOT + 3, colours.ridden, colours.halo, density),
		openChosen: stamp(DOT + 3, colours.halo, colours.open, density),
		speck: stamp(SPECK, colours.open, null, density)
	};
	const climbFont = `650 14px ${font}`;
	const townFont = `500 13px ${font}`;
	const widths = new Map<string, number>();

	return (
		pen: CanvasRenderingContext2D,
		view: MapView,
		size: MapSize,
		/** The right edge of the screen in this picture: names stay left of it. */
		edge: number,
		chosen: string | null,
		showTowns: boolean
	): void => {
		pen.setTransform(density, 0, 0, density, 0, 0);
		pen.clearRect(0, 0, size.width, size.height);
		pen.lineCap = pen.lineJoin = 'round';
		const at = onScreen(view, size);
		const marks = placeMarks(climbs, view, size, chosen);

		/** Follows the road of one climb. */
		const trace = ({ climb: { road } }: Mark) => {
			let [px, py] = [at.x(road[0]), at.y(road[1])];
			pen.moveTo(px, py);
			for (let i = 2; i < road.length; i += 2) {
				const [x, y] = [at.x(road[i]), at.y(road[i + 1])];
				// Steps too short to see are left out, but never the top.
				if (i < road.length - 2 && Math.abs(x - px) + Math.abs(y - py) < 3) continue;
				pen.lineTo(x, y);
				[px, py] = [x, y];
			}
		};
		/** Draws a group of roads in one colour, with a light edge. */
		const roads = (list: readonly Mark[], color: string, width: number, halo: number) => {
			if (!list.length) return;
			pen.beginPath();
			list.forEach(trace);
			pen.strokeStyle = colours.halo;
			pen.lineWidth = halo;
			pen.stroke();
			pen.strokeStyle = color;
			pen.lineWidth = width;
			pen.stroke();
		};
		const drawn = marks.filter(({ road, climb }) => road && climb.id !== chosen);
		/** True when the athlete has ridden this climb. */
		const isRidden = ({ climb }: Mark) => climb.rides > 0;
		/** Draws the mark at the top of one climb. */
		const put = ({ climb, full, x, y }: Mark) => {
			const picked = climb.id === chosen;
			const kind = isRidden({ climb } as Mark)
				? picked
					? dots.riddenChosen
					: dots.ridden
				: !full
					? dots.speck
					: picked
						? dots.openChosen
						: dots.open;
			pen.drawImage(kind.canvas, x - kind.side / 2, y - kind.side / 2, kind.side, kind.side);
		};
		const open = marks.filter((mark) => !isRidden(mark));
		const ridden = marks.filter(isRidden);
		for (const mark of open) if (!mark.full) put(mark);
		roads(
			drawn.filter((mark) => !isRidden(mark)),
			colours.open,
			4,
			8
		);
		for (const mark of open) if (mark.full && mark.climb.id !== chosen) put(mark);
		roads(drawn.filter(isRidden), colours.ridden, 4, 8);
		// The heaviest last, so it lies on top.
		for (const mark of ridden.toReversed()) if (mark.climb.id !== chosen) put(mark);
		const picked = marks.find(({ climb }) => climb.id === chosen);
		if (picked) {
			if (picked.road) roads([picked], isRidden(picked) ? colours.ridden : colours.open, 6, 11);
			put(picked);
		}

		pen.textBaseline = 'middle';
		const room = labelRoom((text) => {
			const key = pen.font + text;
			let width = widths.get(key);
			if (width === undefined) widths.set(key, (width = pen.measureText(text).width));
			return width;
		}, size);
		/** Writes a name next to a mark, if there is room. */
		const word = (text: string, x: number, y: number, gap: number, ink: string) => {
			const label = room.beside(text, x, y, gap, edge);
			if (!label) return;
			pen.strokeStyle = colours.land;
			pen.lineWidth = 4;
			pen.strokeText(text, label.x, label.y);
			pen.fillStyle = ink;
			pen.fillText(text, label.x, label.y);
		};
		pen.font = climbFont;
		if (view.scale > NAMES_SCALE) {
			const named = marks.filter(({ full }) => full);
			if (picked) word(nameOf(picked.climb), picked.x, picked.y, 16, colours.ink);
			for (const { climb, x, y } of named)
				if (climb.id !== chosen && climb.name) word(climb.name, x, y, 13, colours.ink);
		} else
			for (const { name, x, y } of names) {
				const [left, top] = [at.x(x), at.y(y)];
				if (left > 0 && left < size.width && top > 0 && top < size.height)
					word(name, left - 40, top - 18, 0, colours.ink);
			}
		if (!showTowns) return;
		pen.font = townFont;
		for (const { name, x: townX, y: townY, big } of towns) {
			const [x, y] = [at.x(townX), at.y(townY)];
			if (!big && view.scale < TOWNS_SCALE) continue;
			if (x < 0 || x > size.width || y < 0 || y > size.height) continue;
			if (marks.some((mark) => mark.full && Math.hypot(mark.x - x, mark.y - y) < 14)) continue;
			pen.fillStyle = colours.town;
			pen.fillRect(x - 2, y - 2, 4, 4);
			word(name, x, y, 7, colours.town);
		}
	};
}
