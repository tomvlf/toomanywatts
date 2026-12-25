// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { joinAtlas, shapeClimb, type ClimbRides } from '../../../domain/terrain/atlas';
import type { AtlasClimb } from '../../../application/dto';
import { areaNames, byWeight, climbsAt, climbsIn, labelRoom, placeMarks } from './marks';

const size = { width: 400, height: 400 };
const at = (id: string, lat: number, lng: number, gainM = 50) =>
	shapeClimb({
		id,
		name: id,
		side: null,
		aliases: [],
		category: null,
		lengthM: 1000,
		gainM,
		gainSampled: false,
		maxGrade: null,
		heights: null,
		road: [
			{ lat: lat - 0.01, lng },
			{ lat, lng }
		]
	});
const once: ClimbRides = { rides: 1, bestMs: 1000, lastMs: 5 };
const atlas = (list: ReturnType<typeof at>[], ridden: string[] = []): AtlasClimb[] =>
	byWeight(joinAtlas(list, new Map(ridden.map((id) => [id, once])), []));
const viewOf = ({ road }: { road: Float64Array }, scale: number) => ({
	x: road[road.length - 2],
	y: road[road.length - 1],
	scale
});

describe('climbs on the map', () => {
	it('gives a dot to what was ridden and to what has room, and a speck to the rest', () => {
		const close = [at('big', 50.8, 3.6, 90), at('small', 50.8001, 3.6), at('mine', 50.8, 3.6001)];
		const climbs = atlas(close, ['mine']);
		const kinds = (scale: number, chosen: string | null = null) =>
			Object.fromEntries(
				placeMarks(climbs, viewOf(close[0], scale), size, chosen).map((mark) => [
					mark.climb.id,
					mark.full
				])
			);
		expect(kinds(30_000)).toEqual({ mine: true, big: false, small: false });
		expect(kinds(30_000, 'small')).toEqual({ mine: true, big: false, small: true });
		// All of Europe: only the ridden ones stand out.
		const lonely = atlas([at('alone', 45, 6)]);
		expect(placeMarks(lonely, viewOf(lonely[0], 3000), size, null)[0].full).toBe(false);
		expect(placeMarks(lonely, viewOf(lonely[0], 30_000), size, null)[0].full).toBe(true);
	});

	it('draws a road once it is longer than its dot, and leaves out what is elsewhere', () => {
		const climbs = atlas([at('here', 50.8, 3.6), at('spain', 43, -5)]);
		const marks = (scale: number) =>
			placeMarks(climbs, viewOf(at('here', 50.8, 3.6), scale), size, null);
		expect(marks(100_000).map(({ climb, road }) => [climb.id, road])).toEqual([['here', false]]);
		expect(marks(1_000_000)[0]).toMatchObject({ road: true, x: 200, y: 200 });
	});

	it('finds the climb under a finger by its dot, its road or its speck', () => {
		const climbs = atlas([at('left', 50.8, 3.6), at('right', 50.8, 3.601)]);
		const view = viewOf(at('left', 50.8, 3.6), 1_000_000);
		const hit = (x: number, y: number) => climbsAt(climbs, view, size, { x, y }).map((c) => c.id);
		expect(hit(200, 200)).toEqual(['left', 'right']);
		expect(hit(203, 200)).toEqual(['right', 'left']);
		// Below the top the road runs down the screen.
		expect(hit(190, 225)).toEqual(['left', 'right']);
		expect(hit(120, 200)).toEqual([]);
	});

	it('lists the climbs whose top the panel leaves in view', () => {
		const climbs = atlas([at('here', 50.8, 3.6), at('spain', 43, -5)]);
		const view = viewOf(at('here', 50.8, 3.6), 100_000);
		const all = { left: 0, top: 0, right: 400, bottom: 400 };
		expect(climbsIn(climbs, view, size, all).map((c) => c.id)).toEqual(['here']);
		expect(climbsIn(climbs, view, size, { ...all, bottom: 150 })).toEqual([]);
	});

	it('keeps names off each other and inside the picture', () => {
		const room = labelRoom((text) => text.length * 8, size);
		expect(room.beside('Paterberg', 100, 100, 13)).toEqual({ text: 'Paterberg', x: 113, y: 100 });
		expect(room.beside('Koppenberg', 120, 110, 13)).toBeNull();
		// No room on the right: left of its dot.
		expect(room.beside('Cauberg', 380, 300, 13)?.x).toBe(380 - 13 - 56);
	});

	it('names the areas ridden in and the five largest others', () => {
		const area = (id: string, rides: number) => ({ id, name: id.toUpperCase(), climbs: 1, rides });
		const climbs = atlas([at('a', 50.8, 3.6), at('b', 50.9, 3.6)]);
		const areas = [area('flanders', 3), ...[1, 2, 3, 4, 5, 6].map((n) => area(`x${n}`, 0))];
		const names = areaNames(areas, climbs);
		expect(names).toHaveLength(6);
		expect(names[0]).toMatchObject({ name: 'FLANDERS', y: at('b', 50.9, 3.6).road[3] });
	});
});
