// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { ZoneSet } from '../application/dto';
import { ribbonSegments } from './zone-ribbon';

const total = (shares: { share: number }[]) => shares.reduce((sum, item) => sum + item.share, 0);

it('lays power zones out in proportion between 50% and 150% of FTP', () => {
	// Coggan's levels for FTP 200 W.
	const set: ZoneSet = {
		threshold: 200,
		zones: [
			{ id: '1', name: 'Active recovery', low: null, high: 109 },
			{ id: '2', name: 'Endurance', low: 110, high: 151 },
			{ id: '3', name: 'Tempo', low: 152, high: 181 },
			{ id: '4', name: 'Lactate threshold', low: 182, high: 211 },
			{ id: '5', name: 'VO2max', low: 212, high: 241 },
			{ id: '6', name: 'Anaerobic capacity', low: 242, high: 301 },
			{ id: '7', name: 'Neuromuscular power', low: 302, high: null }
		]
	};
	const segments = ribbonSegments(set, false);
	expect(segments.map((segment) => segment.id)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
	expect(total(segments)).toBeCloseTo(100, 0);
	// Endurance spans more of the axis than tempo; no zone is narrower than the floor.
	expect(segments[1]!.share).toBeGreaterThan(segments[2]!.share);
	expect(Math.min(...segments.map((segment) => segment.share))).toBeGreaterThanOrEqual(6);
});

it('lays pace zones out as speed, so the fastest zone is last and widths stay positive', () => {
	const set: ZoneSet = {
		threshold: 240,
		zones: [
			{ id: '1', name: 'Recovery', low: null, high: 310 },
			{ id: '2', name: 'Aerobic', low: 310, high: 274 },
			{ id: '3', name: 'Tempo', low: 274, high: 254 },
			{ id: '4', name: 'Sub-threshold', low: 254, high: 240 },
			{ id: '5a', name: 'Super-threshold', low: 240, high: 233 },
			{ id: '5b', name: 'Aerobic capacity', low: 233, high: 216 },
			{ id: '5c', name: 'Anaerobic capacity', low: 216, high: null }
		]
	};
	const segments = ribbonSegments(set, true);
	expect(total(segments)).toBeCloseTo(100, 0);
	for (const segment of segments) expect(segment.share).toBeGreaterThan(0);
	// Zone 1 runs from half threshold speed to 240/310 of it, wider than zone 4's few seconds.
	expect(segments[0]!.share).toBeGreaterThan(segments[3]!.share);
	// The open fastest zone runs to the 150% edge of the axis.
	expect(segments[6]!.share).toBeGreaterThan(segments[4]!.share);
});
