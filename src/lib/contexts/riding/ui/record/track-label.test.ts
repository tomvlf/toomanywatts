// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { backPoint, distanceM, drawTrackLabel, type LabelPen } from './track-label';

/** A pen that records its ops, so the drawing can be asserted without a canvas. */
function recordingPen() {
	const ops: [string, ...unknown[]][] = [];
	const pen: LabelPen = {
		fillStyle: '',
		strokeStyle: '',
		lineWidth: 1,
		lineJoin: 'round',
		lineCap: 'butt',
		fillRect: (...args) => void ops.push(['fillRect', ...args]),
		beginPath: () => void ops.push(['beginPath']),
		moveTo: (...args) => void ops.push(['moveTo', ...args]),
		lineTo: (...args) => void ops.push(['lineTo', ...args]),
		closePath: () => void ops.push(['closePath']),
		stroke: () => void ops.push(['stroke']),
		arc: (...args) => void ops.push(['arc', ...args]),
		fill: () => void ops.push(['fill']),
		save: () => void ops.push(['save']),
		restore: () => void ops.push(['restore']),
		translate: (...args) => void ops.push(['translate', ...args]),
		rotate: (...args) => void ops.push(['rotate', ...args])
	};
	return { pen, ops };
}

/** One degree of latitude is about 111.32 km; these points lie on the equator for simple math. */
const at = (lat: number, lng: number): LatLng => ({ lat, lng });

describe('distanceM', () => {
	it('measures equirectangular metres', () => {
		expect(distanceM(at(0, 0), at(0, 1))).toBeCloseTo(111_320, -1);
		expect(distanceM(at(0, 0), at(1, 0))).toBeCloseTo(111_320, -1);
		expect(distanceM(at(60, 0), at(60, 1))).toBeCloseTo(111_320 * 0.5, -1);
	});
});

describe('backPoint', () => {
	it('finds the point 60 m back along the track', () => {
		// 0.001 deg lat is ~111 m; two steps back is ~222 m, one step ~111 m.
		const path = [at(0, 0), at(0.001, 0), at(0.002, 0)];
		expect(backPoint(path, at(0.002, 0), 60)).toEqual(at(0.001, 0));
	});

	it('is null without 60 m of track', () => {
		expect(backPoint([at(0, 0)], at(0, 0), 60)).toBeNull();
		expect(backPoint([at(0, 0), at(0.0001, 0)], at(0.0001, 0), 60)).toBeNull();
	});
});

describe('drawTrackLabel', () => {
	const options = (over: Partial<Parameters<typeof drawTrackLabel>[1]> = {}) => ({
		size: 200,
		pxPerM: 0.105,
		path: [] as LatLng[],
		position: null as LatLng | null,
		land: '#d1ddc4',
		track: '#14202b',
		mark: '#ffffff',
		me: '#1c5ee0',
		...over
	});

	it('fills the land and draws nothing without a position', () => {
		const { pen, ops } = recordingPen();
		drawTrackLabel(pen, options());
		expect(ops).toEqual([['fillRect', 0, 0, 200, 200]]);
	});

	it('draws the track north-up at 105 px per km, rider centered', () => {
		const { pen, ops } = recordingPen();
		// 1 km north of the rider is ~0.009 deg lat; 1 km east ~0.009 deg lng at the equator.
		const center = at(0, 0);
		const north = at(0.008993, 0);
		const east = at(0, 0.008993);
		drawTrackLabel(pen, options({ path: [north, center, east], position: center }));
		const move = ops.find((op) => op[0] === 'moveTo');
		const lines = ops.filter((op) => op[0] === 'lineTo');
		// The first point (1 km north) projects above the center: y = 100 - 105.
		expect(move?.[1]).toBeCloseTo(100, 0);
		expect(move?.[2]).toBeCloseTo(-5, 0);
		// The rider (center) projects to the middle, then 1 km east to x = 100 + 105.
		expect(lines[0]?.[1]).toBeCloseTo(100, 0);
		expect(lines[0]?.[2]).toBeCloseTo(100, 0);
		expect(lines[1]?.[1]).toBeCloseTo(205, 0);
		expect(lines[1]?.[2]).toBeCloseTo(100, 0);
	});

	it('draws a dot without 60 m of track and an arrow with it', () => {
		const short = recordingPen();
		drawTrackLabel(short.pen, options({ path: [at(0, 0)], position: at(0, 0) }));
		expect(short.ops.some((op) => op[0] === 'arc')).toBe(true);
		expect(short.ops.some((op) => op[0] === 'rotate')).toBe(false);

		const long = recordingPen();
		const path = [at(0, 0), at(0.001, 0), at(0.002, 0)];
		drawTrackLabel(long.pen, options({ path, position: at(0.002, 0) }));
		expect(long.ops.some((op) => op[0] === 'arc')).toBe(false);
		const rotate = long.ops.find((op) => op[0] === 'rotate');
		// The track runs north, so the arrow points up: -90 degrees.
		expect(rotate?.[1]).toBeCloseTo(-Math.PI / 2, 5);
	});
});
