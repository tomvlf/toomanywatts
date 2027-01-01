// SPDX-License-Identifier: Apache-2.0
/**
 * The finish proof, driving a real capture on a fake clock: 30 s of a two-interval workout
 * frozen with finish() gives a review with both intervals, recording stops, and the save
 * afterwards stores the same computed result — the performance worker answers exactly once.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { deleteDB } from 'idb';
import type { DeviceClock } from './contexts/devices/domain/ports';

// The capture reads this clock for the recorder, the simulator and the controllers.
vi.mock('./contexts/devices/infrastructure/gateways/clock', async () => {
	const { manualClock } = await import('./contexts/devices/domain/memory');
	return { browserClock: manualClock(Date.now()) };
});

import { browserClock } from './contexts/devices/infrastructure/gateways/clock';
import { computePerformance } from './contexts/analysis/domain/performance/compute';
import type { PerformanceInput } from './contexts/analysis/domain/model';
import {
	beginActivity,
	runWorkout,
	saveBodyWeight,
	type Cockpit,
	type LiveReading
} from './activity';
import { recordingSamplesReader } from './contexts/persistence/infrastructure/repositories/analysis-jobs.idb';
import { everySecond, normalizedPower } from './shared-kernel/load-math';
import type { WorkoutPlan } from './contexts/riding/application/use-cases/RunWorkout';

const clock = browserClock as DeviceClock & { advance(ms: number): Promise<void> };

/** How often the performance worker was asked; the finish chain must ask exactly once. */
let performanceCalls = 0;
/** Set to make the next analysis fail, as a crashed worker does. */
let failNext = false;
/** Milliseconds between two ticks of the timer; a busy phone is late now and then. */
let tickMs = 1000;

/**
 * The timer worker, woken by the same fake clock once a second until terminated; the
 * performance worker is answered in process, computing like the real one.
 */
class FakeWorker {
	onmessage: ((event: { data: unknown }) => void) | null = null;
	onerror: ((event: unknown) => void) | null = null;
	onmessageerror: ((event: unknown) => void) | null = null;
	#cancel: (() => void) | undefined;
	#performance: boolean;
	constructor(url: string | URL) {
		this.#performance = String(url).includes('performance.worker');
		if (this.#performance) return;
		const fire = () => {
			this.#cancel = clock.after(tickMs, () => {
				this.onmessage?.({ data: 'tick' });
				fire();
			});
		};
		fire();
	}
	postMessage(input: unknown) {
		if (!this.#performance) return;
		performanceCalls++;
		const result = failNext
			? { ok: false, error: 'The analysis failed.' }
			: computePerformance(input as PerformanceInput);
		failNext = false;
		queueMicrotask(() => this.onmessage?.({ data: result }));
	}
	terminate() {
		this.#cancel?.();
	}
}
vi.stubGlobal('Worker', FakeWorker);

const storage = new Map<string, string>();
vi.stubGlobal('localStorage', {
	getItem: (key: string) => storage.get(key) ?? null,
	setItem: (key: string, value: string) => void storage.set(key, value),
	removeItem: (key: string) => void storage.delete(key)
});

const problems: string[] = [];
const report = (message: string) => problems.push(message);

beforeEach(async () => {
	storage.set('tmw.cockpit.bike', '9');
	// A rider plus bike mass, so the simulator measures speed.
	const saved = await saveBodyWeight('ride', 80);
	if (!saved.ok) throw new Error(saved.error);
	performanceCalls = 0;
	tickMs = 1000;
});

afterEach(async () => {
	await deleteDB('tmw');
	problems.length = 0;
});

const target = (watts: number) => ({ watts, percent: null, pace: null, hr: null });

const plan: WorkoutPlan = {
	workoutId: 'w-finish',
	ftp: 250,
	steps: [
		{ seconds: 15, phase: 'main', from: target(200), to: target(200), cadence: null },
		{ seconds: 15, phase: 'main', from: target(200), to: target(200), cadence: null }
	]
};

it('freezes into a review once, stops recording, and saves the same compute', async () => {
	const updates: LiveReading[] = [];
	const begun = await beginActivity(
		'ride',
		'indoor',
		true,
		{ ftp: 250 },
		(update) => updates.push(update),
		report,
		report
	);
	if (!begun.ok) throw new Error(begun.error);
	const cockpit: Cockpit = begun.value;
	const run = runWorkout(cockpit, plan, () => {});
	if (!run.ok) throw new Error(run.error);

	await clock.advance(30_000);
	expect(updates.at(-1)?.seconds).toBe(30);

	const finished = await cockpit.finish();
	if (!finished.ok) throw new Error(finished.error);
	const review = finished.value;
	// The review carries the ride's totals and both intervals of the prescription.
	expect(review.figures.seconds).toBe(30);
	expect(review.steps).toEqual(plan.steps);
	expect(review.durations).toEqual([15, 15]);
	expect(review.workout?.rows).toHaveLength(2);
	expect(review.workout?.rows.map((row) => row.interval)).toEqual([1, 2]);
	expect(review.workout?.rows.map((row) => row.seconds)).toEqual([15, 15]);
	expect(review.workout?.onTarget?.total).toBe(2);
	// The unknown workout gives no title.
	expect(review.name).toBe('');
	// Analysis ran once, for the freeze.
	expect(performanceCalls).toBe(1);

	// Recording stopped: no second is added after the freeze.
	const marked = updates.length;
	await clock.advance(5000);
	expect(updates.length).toBe(marked);
	expect(problems).toEqual([]);

	// Finishing again answers the same review without computing again.
	const again = await cockpit.finish();
	expect(again.ok && again.value === review).toBe(true);
	expect(performanceCalls).toBe(1);

	// The save stores the frozen buffers with the same computed result: still one compute.
	const saved = await cockpit.save();
	if (!saved.ok) throw new Error(saved.error);
	expect(performanceCalls).toBe(1);
	const stored = await recordingSamplesReader().get(saved.value);
	const samples = stored.ok ? (stored.value ?? []) : [];
	expect(samples).toHaveLength(30);
});

it('goes on recording when the analysis fails, and finishes on a second try', async () => {
	const begun = await beginActivity('ride', 'indoor', true, { ftp: 250 }, () => {}, report, report);
	if (!begun.ok) throw new Error(begun.error);
	const run = runWorkout(begun.value, plan, () => {});
	if (!run.ok) throw new Error(run.error);
	await clock.advance(10_000);
	failNext = true;
	expect(await begun.value.finish()).toEqual({ ok: false, error: 'The analysis failed.' });
	await clock.advance(10_000);

	// Finished from a pause, a failure leaves the ride paused until the rider resumes.
	await begun.value.pause();
	failNext = true;
	expect((await begun.value.finish()).ok).toBe(false);
	await clock.advance(10_000);
	await begun.value.proceed();
	await clock.advance(10_000);

	const finished = await begun.value.finish();
	expect(finished.ok && finished.value.figures.seconds).toBe(30);
	expect((await begun.value.save()).ok).toBe(true);
});

it('shows the same normalized power after the ride as the activity page, also with late ticks', async () => {
	// A busy phone wakes the timer late, so every third second has no reading.
	tickMs = 1500;
	const begun = await beginActivity('ride', 'indoor', true, { ftp: 250 }, () => {}, report, report);
	if (!begun.ok) throw new Error(begun.error);
	const run = runWorkout(begun.value, plan, () => {});
	if (!run.ok) throw new Error(run.error);
	await clock.advance(60_000);
	const finished = await begun.value.finish();
	if (!finished.ok) throw new Error(finished.error);
	const saved = await begun.value.save();
	if (!saved.ok) throw new Error(saved.error);
	const stored = await recordingSamplesReader().get(saved.value);
	const samples = stored.ok ? (stored.value ?? []) : [];
	// How the activity page works it out from the saved ride.
	const later = normalizedPower(
		everySecond(samples).map(({ at, power }) => ({ at, value: power }))
	);
	expect(later).toBeGreaterThan(0);
	expect(finished.value.figures.normalizedPower).toBeCloseTo(later!, 6);
});
