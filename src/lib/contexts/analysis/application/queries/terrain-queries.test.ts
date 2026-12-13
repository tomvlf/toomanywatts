// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { readClimbs } from './climbs';
import { readSegmentHistory, readSegments } from './segments';
import { exportClimbsCsv } from './export-climbs-csv';
import { memoryClimbRepository, memorySegmentRepository } from '../../domain/ports';
import type { StoredClimb } from '../../domain/terrain/rows';

const climb = (id: string, trackId: string): StoredClimb => ({
	id,
	trackId,
	startIdx: 0,
	endIdx: 50,
	startM: 0,
	endM: 500,
	lengthM: 500,
	gain: 30,
	loss: 0,
	avgGrade: 6,
	steepest100: { lengthM: 100, grade: 8.5, startM: 200, endM: 300 },
	steepest500: null,
	steepest1000: null,
	fiets: 0.18,
	category: null,
	polyline: []
});

it('reads stored climbs, narrowed to one track when asked', async () => {
	const repo = memoryClimbRepository([climb('a', 'track-1'), climb('b', 'track-2')]);
	const read = readClimbs(repo);
	expect(await read()).toMatchObject({ ok: true, value: [{ id: 'a' }, { id: 'b' }] });
	expect(await read({ trackId: 'track-2' })).toMatchObject({ ok: true, value: [{ id: 'b' }] });
});

it('summarizes segments by ridden count and keeps only the fastest efforts', async () => {
	const repo = memorySegmentRepository([
		{
			id: 'seg-1',
			points: [{ lat: 0, lng: 0 }],
			lengthM: 1000,
			rides: [
				{ trackId: 't1', startedAt: 30, elapsedMs: 900 },
				{ trackId: 't2', startedAt: 20, elapsedMs: 500 },
				{ trackId: 't3', startedAt: 10, elapsedMs: 700 },
				{ trackId: 't4', startedAt: 40, elapsedMs: null }
			]
		},
		{ id: 'seg-2', points: [], lengthM: 500, rides: [] }
	]);
	const summaries = await readSegments(repo)();
	expect(summaries.ok && summaries.value.map((s) => [s.id, s.timesRidden])).toEqual([
		['seg-1', 4],
		['seg-2', 0]
	]);
	const seg1 = summaries.ok ? summaries.value[0] : undefined;
	// The three fastest timed rides lead; the untimed ride never becomes a best effort.
	expect(seg1?.bestEfforts.map((ride) => ride.trackId)).toEqual(['t2', 't3', 't1']);
	const history = await readSegmentHistory(repo)('seg-1');
	expect(history.ok && history.value.rides).toHaveLength(4);
	expect(await readSegmentHistory(repo)('seg-none')).toEqual({
		ok: false,
		error: 'No segment with this ID.'
	});
});

it('exports climbs as CSV text with a header row and empty cells for missing windows', async () => {
	const repo = memoryClimbRepository([climb('a', 'track-1')]);
	const exported = await exportClimbsCsv(repo)();
	expect(exported.ok).toBe(true);
	const csv = exported.ok ? exported.value : '';
	const [header, row] = csv.split('\r\n');
	expect(header).toContain('trackId,');
	expect(header).toContain('steepest100GradePercent');
	expect(row!.startsWith('a,track-1,0,50,0,500,500,30,0,6,8.5,200,300,,,,,,,0.18,')).toBe(true);
	// No climbs at all still yields an honest header-only file.
	const empty = await exportClimbsCsv(memoryClimbRepository())();
	expect(empty.ok && empty.value.split('\r\n')).toHaveLength(1);
});
