// SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atlasAreas, joinAtlas, shapeClimb, type ClimbRides } from '../../../domain/terrain/atlas';
import type { AtlasClimb, AtlasGround } from '../../../application/dto';
import { groundPainter } from './ground';
import { byWeight, FAR_SCALE, NAMES_SCALE } from './marks';
import { marksPainter } from './paint-marks';

/** A pen that writes down what it is told, with the colours it had at that moment. */
function recorder() {
	const calls: [name: string, args: unknown[], fill: string, stroke: string][] = [];
	const state: Record<string, unknown> = { fillStyle: '', strokeStyle: '', font: '' };
	const pen = new Proxy(state, {
		get(target, key: string) {
			if (key in target) return target[key];
			if (key === 'measureText') return (text: string) => ({ width: text.length * 7 });
			return (...args: unknown[]) =>
				void calls.push([key, args, String(target.fillStyle), String(target.strokeStyle)]);
		}
	});
	const said = (name: string) => calls.filter(([call]) => call === name);
	return { pen: pen as unknown as CanvasRenderingContext2D, calls, said };
}

class FakePath {
	points: [number, number][] = [];
	closed = false;
	lineTo(x: number, y: number) {
		this.points.push([x, y]);
	}
	closePath() {
		this.closed = true;
	}
}

beforeEach(() => {
	vi.stubGlobal('Path2D', FakePath);
	// Every dot is stamped from a small canvas of its own.
	vi.stubGlobal('document', {
		createElement: () => ({ width: 0, height: 0, getContext: () => recorder().pen })
	});
});
afterEach(() => vi.unstubAllGlobals());

const size = { width: 400, height: 400 };
/** Near enough for a road of 2 km to be longer than its dot. */
const CLOSE = 300_000;

describe('the ground', () => {
	const square = (x: number, y: number) =>
		Float64Array.from([x, y, x + 0.01, y, x + 0.01, y + 0.01, x, y + 0.01]);
	const ground: AtlasGround = {
		land: [square(0.5, 0.3), square(0.9, 0.9)],
		rivers: [Float64Array.from([0.5, 0.3, 0.51, 0.31])],
		towns: []
	};
	const colours = { sea: 'sea', land: 'land', border: 'border', river: 'river' };
	const draw = (scale: number) => {
		const drawn = recorder();
		groundPainter(ground)(drawn.pen, { x: 0.505, y: 0.305, scale }, size, 2, colours);
		return drawn;
	};

	it('fills the sea and only the land in view', () => {
		const { said } = draw(FAR_SCALE * 2);
		expect(said('fillRect')).toEqual([['fillRect', [0, 0, 800, 800], 'sea', '']]);
		const [[, [path], fill]] = said('fill');
		expect(said('fill')).toHaveLength(1);
		expect(fill).toBe('land');
		expect((path as FakePath).closed).toBe(true);
	});

	it('leaves rivers out from far away', () => {
		const rivers = (scale: number) =>
			draw(scale)
				.said('stroke')
				.filter(([, , , stroke]) => stroke === 'river').length;
		expect(rivers(FAR_SCALE * 2)).toBe(1);
		expect(rivers(FAR_SCALE / 2)).toBe(0);
	});
});

describe('the climbs', () => {
	const at = (id: string, lat: number, lng: number) =>
		shapeClimb({
			id,
			name: id,
			side: null,
			aliases: [],
			category: null,
			lengthM: 1000,
			gainM: 50,
			gainSampled: false,
			maxGrade: null,
			heights: null,
			road: [
				{ lat: lat - 0.02, lng },
				{ lat: lat - 0.01, lng: lng + 0.00001 },
				{ lat, lng }
			]
		});
	const once: ClimbRides = { rides: 1, bestMs: 1000, lastMs: 5 };
	const climbs: AtlasClimb[] = byWeight(
		joinAtlas(
			[at('mine', 50.8, 3.6), at('open', 50.83, 3.65), at('hidden', 50.8301, 3.65)],
			new Map([['mine', once]]),
			[]
		)
	);
	const mine = climbs.find(({ id }) => id === 'mine')!;
	const [x, y] = [mine.road[mine.road.length - 2], mine.road[mine.road.length - 1]];
	const colours = {
		ridden: 'ridden',
		open: 'open',
		land: 'land',
		halo: 'halo',
		ink: 'ink',
		town: 'town'
	};
	const areas = atlasAreas(climbs);
	const towns: AtlasGround['towns'] = [
		{ name: 'Big', x: x + 0.0005, y: y + 0.0009, big: true },
		{ name: 'Small', x: x - 0.0009, y: y + 0.0009, big: false },
		{ name: 'Under', x, y, big: true },
		{ name: 'Away', x: x + 0.4, y, big: true }
	];
	const draw = (scale: number, chosen: string | null = null, showTowns = false) => {
		const drawn = recorder();
		marksPainter(climbs, areas, towns, colours, 'Figtree', 2)(
			drawn.pen,
			{ x, y, scale },
			size,
			size.width,
			chosen,
			showTowns
		);
		return { ...drawn, words: drawn.said('fillText').map(([, [text]]) => text) };
	};

	it('stamps every climb and names the ones with room', () => {
		const { said, words } = draw(CLOSE);
		expect(said('drawImage')).toHaveLength(3);
		expect(words).toContain('mine');
		expect(words).not.toContain(areas[0].name);
		// A road is a halo with its colour on top.
		expect(said('stroke').map(([, , , stroke]) => stroke)).toEqual([
			'halo',
			'open',
			'halo',
			'ridden'
		]);
	});

	it('draws the chosen climb last and names it first', () => {
		const { said, words } = draw(CLOSE, 'hidden');
		expect(words[0]).toBe('hidden');
		expect(said('drawImage')).toHaveLength(3);
		expect(said('stroke').at(-1)?.[3]).toBe('open');
		expect(draw(CLOSE, 'mine').said('stroke').at(-1)?.[3]).toBe('ridden');
	});

	it('names areas instead of climbs from far away', () => {
		expect(draw(NAMES_SCALE / 2).words).toEqual([areas[0].name]);
	});

	it('writes towns beside the climbs, small ones only from near', () => {
		const near = draw(50_000, null, true).words;
		expect(near).toEqual(expect.arrayContaining(['Big', 'Small']));
		expect(near).not.toContain('Under');
		expect(near).not.toContain('Away');
		expect(draw(30_000, null, true).words).not.toContain('Small');
		expect(draw(50_000).words).not.toContain('Big');
	});
});
