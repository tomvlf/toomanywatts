// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it } from 'vitest';
import { deleteDB } from 'idb';
import { registerSports, SPORTS } from './shared-kernel/sports';
import { SimulatedTrainerGateway } from './contexts/devices/domain/ports';
import { manualClock } from './contexts/devices/domain/memory';
import { StartSession } from './contexts/riding/application/use-cases/StartSession';
import { computePerformance } from './contexts/analysis/domain/performance/compute';
import { readRecordingForCoaching } from './contexts/analysis/application/queries/recording-review';
import { analysisRecordingReader } from './contexts/coaching/infrastructure/acl/analysis-recording-reader';
import { recordingRepository } from './contexts/persistence/infrastructure/repositories/training';
import { recordingSamplesReader } from './contexts/persistence/infrastructure/repositories/analysis-jobs.idb';
import { withTrainingDB } from './contexts/persistence/infrastructure/db';
import type { Thresholds } from './contexts/analysis/application/dto';
import { saveRecorded } from './activity';

afterEach(async () => deleteDB('tmw'));

it('takes an isolated third descriptor through simulation, analysis, commit and coaching read', async () => {
	const registry = registerSports({
		...SPORTS.run,
		id: 'snowshoe',
		label: 'Snowshoe',
		indoorControl: [],
		autoPauseSpeed: 0.2,
		metrics: ['load', 'bestEfforts'],
		load: 'hrTSS'
	});
	if (!registry.ok) throw Error(registry.error);
	const clock = manualClock();
	const sport = 'snowshoe';
	const simulator = SimulatedTrainerGateway({
		clock,
		sport,
		registry: registry.value,
		script: () => ({ speed: 9, hr: 150, cadence: 140 })
	});
	const active = StartSession(
		{ id: 'test-session', mode: 'indoor', sport, recordingId: 'test-recording' },
		clock,
		registry.value
	);
	if (!active.ok) throw Error(active.error);
	simulator.onSample(active.value.receive);
	expect((await simulator.connect('simulator')).ok).toBe(true);
	for (let i = 0; i < 36; i++) {
		await clock.advance(1000);
		active.value.tick();
	}
	await simulator.disconnect();
	const result = await saveRecorded(
		active.value,
		{ hr: 150 },
		registry.value,
		async (input) => computePerformance(structuredClone(input)),
		true
	);
	expect(result).toEqual({ ok: true, value: 'test-recording' });
	const stored = await recordingRepository().get('test-recording');
	expect(stored?.performance?.bestEfforts?.[0]).toEqual({ seconds: 1, value: 400 });
	expect(stored?.performance).not.toHaveProperty('paceCurve');
	// Measured totals sit beside the performance, where the activity list reads them.
	expect(stored?.performance).not.toHaveProperty('summary');
	expect(stored?.summary).toMatchObject({ avgHr: 150, avgPower: null, source: 'samples' });
	expect(stored?.summary?.distanceM).toBeGreaterThan(0);
	expect(stored?.kind).toBe('indoor');
	// The summary row stays small; the samples are stored apart and read only for analysis.
	expect(stored).not.toHaveProperty('samples');
	const samples = await recordingSamplesReader().get('test-recording');
	expect(samples.ok && samples.value?.length).toBeGreaterThan(0);
	expect(samples.ok && samples.value?.every((s) => s.power === null)).toBe(true);
	expect(stored).toMatchObject({ zoneMinutesTotal: null, z1z2Minutes: null, z5plusMinutes: null });
	const reader = analysisRecordingReader(readRecordingForCoaching(recordingRepository()));
	expect(await reader.get('test-recording')).toMatchObject({
		ok: true,
		value: { sport, loadMethod: 'hrTSS', tss: 1 }
	});
});

it('saves the workout a ride followed with its session', async () => {
	const clock = manualClock();
	const active = StartSession(
		{ id: 'workout-session', mode: 'indoor', sport: 'ride', recordingId: 'workout-recording' },
		clock
	);
	if (!active.ok) throw Error(active.error);
	for (let i = 0; i < 3; i++) {
		await clock.advance(1000);
		active.value.receive({ at: clock.now(), power: 150, cadence: 90, speed: null, hr: null });
		active.value.tick();
	}
	const workout = {
		workoutId: 'library:x',
		ftp: 200,
		laps: [{ index: 0, startedAt: 0, seconds: 3, extendedBy: 0, status: 'unfinished' as const }],
		intensity: [{ at: 0, bias: 100 }],
		targetWatts: [150, 150, 150]
	};
	const result = await saveRecorded(
		active.value,
		{ ftp: 200 },
		SPORTS,
		async (input) => computePerformance(structuredClone(input)),
		false,
		workout
	);
	expect(result).toEqual({ ok: true, value: 'workout-recording' });
	await withTrainingDB(async (db) => {
		expect(await db.get('riding.sessions', 'workout-session')).toMatchObject({ workout });
		// A workout that is no longer on this device gives the ride no title, not a made-up one.
		expect(await db.get('analysis.recordings', 'workout-recording')).not.toHaveProperty('name');
	});
});

it('saves a ride whose threshold field the rider emptied, as one without thresholds', async () => {
	const clock = manualClock();
	const active = StartSession(
		{ id: 'blank-session', mode: 'indoor', sport: 'ride', recordingId: 'blank-recording' },
		clock
	);
	if (!active.ok) throw Error(active.error);
	for (let i = 0; i < 3; i++) {
		await clock.advance(1000);
		active.value.receive({ at: clock.now(), power: 150, cadence: 90, speed: null, hr: null });
		active.value.tick();
	}
	// An emptied number field binds null, not undefined. Recovery copies made before the
	// cockpit dropped blank fields still hold it, so the save must accept it.
	const blank = { hr: null } as unknown as Thresholds;
	const result = await saveRecorded(active.value, blank, SPORTS, async (input) =>
		computePerformance(structuredClone(input))
	);
	expect(result).toEqual({ ok: true, value: 'blank-recording' });
	// Not 'session': a threshold entered later on Athlete can still score this ride.
	await withTrainingDB(async (db) => {
		const stored = await db.get('analysis.recordings', 'blank-recording');
		expect(stored?.thresholds).toEqual({});
		expect(stored?.analysis?.thresholdSource).toBe('none');
	});
});

it('saves the course an indoor ride followed and names the ride after it', async () => {
	const clock = manualClock();
	const active = StartSession(
		{ id: 'course-session', mode: 'indoor', sport: 'ride', recordingId: 'course-recording' },
		clock
	);
	if (!active.ok) throw Error(active.error);
	for (let i = 0; i < 3; i++) {
		await clock.advance(1000);
		active.value.receive({ at: clock.now(), power: 180, cadence: 85, speed: 25, hr: null });
		active.value.tick();
	}
	const result = await saveRecorded(
		active.value,
		{},
		SPORTS,
		async (input) => computePerformance(structuredClone(input)),
		false,
		undefined,
		{ source: { kind: 'route', id: 'route-1' }, name: 'Kemmel loop' }
	);
	expect(result).toEqual({ ok: true, value: 'course-recording' });
	await withTrainingDB(async (db) => {
		expect(await db.get('riding.sessions', 'course-session')).toMatchObject({
			course: { kind: 'route', id: 'route-1' }
		});
		expect(await db.get('analysis.recordings', 'course-recording')).toMatchObject({
			name: 'Kemmel loop',
			kind: 'indoor'
		});
	});
});

it('saves an outdoor ride that never received a GPS fix without a track', async () => {
	const clock = manualClock();
	const active = StartSession(
		{
			id: 'gps-less-session',
			mode: 'outdoor',
			sport: 'ride',
			recordingId: 'gps-less-recording',
			trackId: 'gps-less-track'
		},
		clock
	);
	if (!active.ok) throw Error(active.error);
	for (let i = 0; i < 3; i++) {
		await clock.advance(1000);
		active.value.receive({ at: clock.now(), power: 150, cadence: 90, speed: null, hr: 150 });
		active.value.tick();
	}
	// No fix was ever processed, so the points buffer stays empty while the sensors record.
	expect(active.value.points).toHaveLength(0);
	const result = await saveRecorded(active.value, { ftp: 200 }, SPORTS, async (input) =>
		computePerformance(structuredClone(input))
	);
	expect(result).toEqual({ ok: true, value: 'gps-less-recording' });
	await withTrainingDB(async (db) => {
		// The session and the recording keep their sensor data but reference no track.
		expect(await db.get('riding.sessions', 'gps-less-session')).not.toHaveProperty('trackId');
		const recording = await db.get('analysis.recordings', 'gps-less-recording');
		expect(recording).not.toHaveProperty('trackId');
		expect(recording?.durationMinutes).toBeGreaterThan(0);
		expect(await db.getAll('outdoor.tracks')).toEqual([]);
	});
	const samples = await recordingSamplesReader().get('gps-less-recording');
	expect(samples.ok && samples.value?.length).toBe(3);
});
