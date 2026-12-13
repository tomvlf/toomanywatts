// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it } from 'vitest';
import { deleteDB } from 'idb';
import { registerSports, SPORTS } from './shared-kernel/sports';
import { SimulatedTrainerGateway, manualClock } from './contexts/devices/domain/ports';
import { StartSession } from './contexts/riding/application/use-cases/StartSession';
import { computePerformance } from './contexts/analysis/domain/performance/compute';
import { readRecordingForCoaching } from './contexts/analysis/application/queries/recording-review';
import { analysisRecordingReader } from './contexts/coaching/infrastructure/acl/analysis-recording-reader';
import { recordingRepository } from './contexts/persistence/infrastructure/repositories/training';
import { recordingSamplesReader } from './contexts/persistence/infrastructure/repositories/analysis-jobs.idb';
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
