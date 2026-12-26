// SPDX-License-Identifier: Apache-2.0
import { gradeColor } from '../palette';

/** A hill from the side, drawn from equally spaced heights. */
const PIECES_PER_COLOR = 3;

/** The grade in percent of each piece between two heights (decimetres). */
export function gradesOf(heights: ArrayLike<number>, lengthM: number): number[] {
	const step = lengthM / (heights.length - 1);
	return Array.from(
		{ length: heights.length - 1 },
		(_, i) => ((heights[i + 1] - heights[i]) / 10 / step) * 100
	);
}

/** Rounds to one decimal. */
const tenth = (value: number) => Math.round(value * 10) / 10;

/** The outline from the hill's lowest to its highest point, in a box with ground under it. */
export function outlineOf(
	heights: ArrayLike<number>,
	width: number,
	height: number,
	base: number
): [x: number, y: number][] {
	const all = Array.from(heights);
	const [low, high] = [Math.min(...all), Math.max(...all)];
	const room = height - base - 2;
	return all.map((value, i) => [
		tenth((i / (all.length - 1)) * width),
		tenth(height - base - ((value - low) / (high - low || 1)) * room)
	]);
}

/** One shape per stretch of the same color, so no seams show. */
export function hillShapes(
	heights: ArrayLike<number>,
	lengthM: number,
	width: number,
	height: number,
	base = Math.round(height * 0.14)
): { color: string; path: string }[] {
	const points = outlineOf(heights, width, height, base);
	const grades = gradesOf(heights, lengthM);
	const runs: { color: string; from: number; to: number }[] = [];
	for (let i = 0; i < grades.length; i += PIECES_PER_COLOR) {
		const piece = grades.slice(i, i + PIECES_PER_COLOR);
		const color = gradeColor(
			Math.max(0, piece.reduce((sum, grade) => sum + grade, 0) / piece.length)
		);
		const last = runs.at(-1);
		if (last?.color === color) last.to = i + piece.length;
		else runs.push({ color, from: i, to: i + piece.length });
	}
	return runs.map(({ color, from, to }) => {
		const part = points.slice(from, to + 1);
		const [endX, endY] = part[part.length - 1];
		const right = to === grades.length ? width : tenth(endX + 0.4);
		const line = part.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
		return { color, path: `${line}L${right} ${endY}L${right} ${height}L${part[0][0]} ${height}Z` };
	});
}

/** The road from above in a box, foot to top on the world square. */
export function roadShape(road: Float64Array, width: number, height: number, margin = 5) {
	const xs = road.filter((_, i) => i % 2 === 0);
	const ys = road.filter((_, i) => i % 2 === 1);
	const [west, east] = [Math.min(...xs), Math.max(...xs)];
	const [north, south] = [Math.min(...ys), Math.max(...ys)];
	const zoom = Math.min(
		(width - 2 * margin) / Math.max(east - west, 1e-12),
		(height - 2 * margin) / Math.max(south - north, 1e-12)
	);
	const left = (width - (east - west) * zoom) / 2;
	const top = (height - (south - north) * zoom) / 2;
	const points = Array.from(xs, (x, i): [number, number] => [
		tenth((x - west) * zoom + left),
		tenth((ys[i] - north) * zoom + top)
	]);
	return {
		path: points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(''),
		top: points[points.length - 1]
	};
}
