// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import {
	MemoryRecordingRepository,
	memoryActivityStreams,
	memoryRecordingSamples
} from '../../domain/memory';
import { openActivityStreams } from './activity-streams';

const sample = (at: number, power: number | null) => ({
	at,
	power,
	hr: null,
	cadence: null,
	speedMps: null,
	grade: null
});

function setup() {
	const recordings = new MemoryRecordingRepository([
		{ id: 'ride', samples: [sample(0, 100), sample(1000, 200), sample(2000, 300)] },
		{ id: 'summary-only' }
	]);
	const port = memoryActivityStreams();
	return { port, open: openActivityStreams(memoryRecordingSamples(recordings), port) };
}

it('computes laps from the samples and the aligned workout steps', async () => {
	const { open, port } = setup();
	const opened = await open('ride', { targetWatts: [100, 250, 250], steps: [0, 1, 1] });
	expect(opened.ok && opened.value?.seconds).toBe(3);
	if (!opened.ok || !opened.value) return;
	const laps = await opened.value.laps([0, 1]);
	expect(laps).toMatchObject({
		ok: true,
		value: [
			{ seconds: 1, avgPower: 100, avgTarget: 100 },
			{ seconds: 2, avgPower: 250, avgTarget: 250 }
		]
	});
	expect(port.inputs[0].id).toBe('ride');
});

it('has no lap stats for a ride saved before steps were kept, without asking the port', async () => {
	const { open, port } = setup();
	const opened = await open('ride', { targetWatts: [100, 250, 250] });
	if (!opened.ok || !opened.value) throw Error('not opened');
	expect(await opened.value.laps([0, 1])).toEqual({ ok: true, value: [null, null] });
	expect(port.inputs).toHaveLength(0);
});

it('opens nothing for a recording without samples and reports unreadable storage', async () => {
	const { open } = setup();
	expect(await open('summary-only')).toEqual({ ok: true, value: null });
	const failing = openActivityStreams(
		{ get: vi.fn().mockRejectedValue(Error('closed')) },
		memoryActivityStreams()
	);
	expect(await failing('ride')).toMatchObject({
		ok: false,
		error: expect.stringContaining('closed')
	});
});

it('draws a capped timeline and picks the split length from the ride duration', async () => {
	const { open } = setup();
	const opened = await open('ride', { targetWatts: [100, 250, 250], steps: [0, 1, 1] });
	if (!opened.ok || !opened.value) throw Error('not opened');
	const line = await opened.value.timeline(2);
	expect(line).toMatchObject({
		ok: true,
		value: { bucketSeconds: 2, channels: ['power', 'target'] }
	});
	expect(await opened.value.splits()).toMatchObject({
		ok: true,
		value: { length: 60, rows: [{ from: 0, to: 60, stats: { avgPower: 200 } }] }
	});
});

it('summarizes what was measured with the FTP it is given', async () => {
	const { open } = setup();
	const opened = await open('ride');
	if (!opened.ok || !opened.value) throw Error('not opened');
	expect(await opened.value.measured(200)).toMatchObject({
		ok: true,
		value: { avgPower: 200, maxPower: 300, zones: { totalMinutes: 0.05 } }
	});
});

it('summarizes the spans asked for, in their order', async () => {
	const { open } = setup();
	const opened = await open('ride');
	if (!opened.ok || !opened.value) throw Error('not opened');
	const spans = [
		{ from: 1, to: 3 },
		{ from: 0, to: 1 }
	];
	expect(await opened.value.ranges(spans)).toMatchObject({
		ok: true,
		value: [{ stats: { seconds: 2, avgPower: 250 } }, { stats: { seconds: 1, avgPower: 100 } }]
	});
});

it('finds best efforts, heart rate zones and land for the opened activity', async () => {
	const { open } = setup();
	const opened = await open('ride');
	if (!opened.ok || !opened.value) throw Error('not opened');
	expect(await opened.value.bests([1, 60])).toMatchObject({
		ok: true,
		value: [{ seconds: 1, value: 300 }]
	});
	expect(await opened.value.heartZones([{ low: null, high: null }])).toEqual({
		ok: true,
		value: null
	});
	expect(await opened.value.land([])).toEqual({ ok: true, value: null });
});

it('bins the power of the opened activity', async () => {
	const { open } = setup();
	const opened = await open('ride');
	if (!opened.ok || !opened.value) throw Error('not opened');
	const result = await opened.value.distribution();
	expect(result.ok && result.value?.width).toBe(25);
});
