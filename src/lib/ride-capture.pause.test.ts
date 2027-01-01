// SPDX-License-Identifier: Apache-2.0
/**
 * The pause proof, driving a real capture on a fake clock: 10 s ridden, 60 s paused, 10 s
 * ridden gives 20 samples with one gap, a workout 20 s in, and a course that did not move
 * while paused. The timer worker is stubbed with one that wakes on the same fake clock.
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
	rideCourse,
	runWorkout,
	saveBodyWeight,
	type Cockpit,
	type LiveReading
} from './activity';
import { recordingSamplesReader } from './contexts/persistence/infrastructure/repositories/analysis-jobs.idb';
import type { CourseProfile } from './contexts/riding/domain/course-ride';
import type {
	WorkoutPlan,
	WorkoutSnapshot
} from './contexts/riding/application/use-cases/RunWorkout';
import type { CourseSnapshot } from './contexts/riding/application/use-cases/RideCourse';

const clock = browserClock as DeviceClock & { advance(ms: number): Promise<void> };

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
			this.#cancel = clock.after(1000, () => {
				this.onmessage?.({ data: 'tick' });
				fire();
			});
		};
		fire();
	}
	postMessage(input: unknown) {
		if (!this.#performance) return;
		const result = computePerformance(input as PerformanceInput);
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

async function startRide(): Promise<{ cockpit: Cockpit; updates: LiveReading[] }> {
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
	return { cockpit: begun.value, updates };
}

beforeEach(async () => {
	storage.set('tmw.cockpit.bike', '9');
	// A rider plus bike mass, so the simulator measures speed and the course can move.
	const saved = await saveBodyWeight('ride', 80);
	if (!saved.ok) throw new Error(saved.error);
});

afterEach(async () => {
	await deleteDB('tmw');
	problems.length = 0;
});

const plan: WorkoutPlan = {
	workoutId: 'w-pause',
	ftp: 250,
	steps: [
		{
			seconds: 300,
			phase: 'main',
			from: { watts: 200, percent: null, pace: null, hr: null },
			to: { watts: 200, percent: null, pace: null, hr: null },
			cadence: null
		}
	]
};

it('pauses the whole ride: 10 s ridden, 60 s paused, 10 s ridden gives 20 samples with one gap', async () => {
	const { cockpit, updates } = await startRide();
	let snapshot: WorkoutSnapshot | undefined;
	const run = runWorkout(cockpit, plan, (next) => (snapshot = next));
	if (!run.ok) throw new Error(run.error);

	await clock.advance(10_000);
	expect(updates.at(-1)?.seconds).toBe(10);
	expect(snapshot?.view.elapsed).toBeCloseTo(10, 5);

	expect((await cockpit.pause()).ok).toBe(true);
	const marked = updates.length;
	await clock.advance(60_000);
	// No second was recorded while paused, and every wake-up says so without a sample.
	expect(updates.at(-1)?.seconds).toBe(10);
	expect(updates.slice(marked).length).toBeGreaterThan(0);
	expect(updates.slice(marked).every((u) => u.paused && u.sample === undefined)).toBe(true);
	// The workout clock stopped with the ride.
	expect(snapshot?.view.elapsed).toBeCloseTo(10, 5);

	expect((await cockpit.proceed()).ok).toBe(true);
	await clock.advance(10_000);
	expect(updates.at(-1)?.seconds).toBe(20);
	expect(snapshot?.view.elapsed).toBeCloseTo(20, 5);
	expect(problems).toEqual([]);

	// The saved ride holds 20 samples, and the paused minute is one gap, not 60 zeros.
	const saved = await cockpit.save();
	if (!saved.ok) throw new Error(saved.error);
	const stored = await recordingSamplesReader().get(saved.value);
	const samples = stored.ok ? (stored.value ?? []) : [];
	expect(samples).toHaveLength(20);
	expect(samples[10]!.at - samples[9]!.at).toBeGreaterThanOrEqual(60_000);
});

it('holds the clock from the start of the ride until it ends, so time never goes back', async () => {
	const release = vi.fn();
	clock.hold = vi.fn(() => release);
	try {
		const { cockpit } = await startRide();
		expect(clock.hold).toHaveBeenCalledTimes(1);
		await clock.advance(3000);
		expect((await cockpit.pause()).ok).toBe(true);
		expect(release).not.toHaveBeenCalled();
		cockpit.stop();
		expect(release).toHaveBeenCalledTimes(1);
	} finally {
		delete clock.hold;
	}
});

const profile: CourseProfile = {
	source: { kind: 'route', id: 'route-pause' },
	name: 'Pause col',
	lengthM: 10_000,
	points: Array.from({ length: 1001 }, (_, i) => ({ d: i * 10, alt: 100 + i * 2, grade: 20 }))
};

it('holds a course while paused and moves it again on resume', async () => {
	const { cockpit, updates } = await startRide();
	let snapshot: CourseSnapshot | undefined;
	const run = rideCourse(cockpit, profile, (next) => (snapshot = next));
	if (!run.ok) throw new Error(run.error);

	await clock.advance(10_000);
	const moved = snapshot?.distanceM ?? 0;
	expect(moved).toBeGreaterThan(0);

	expect((await cockpit.pause()).ok).toBe(true);
	await clock.advance(60_000);
	expect(updates.at(-1)?.seconds).toBe(10);
	expect(snapshot?.distanceM).toBe(moved);

	expect((await cockpit.proceed()).ok).toBe(true);
	await clock.advance(10_000);
	expect(updates.at(-1)?.seconds).toBe(20);
	expect(snapshot?.distanceM).toBeGreaterThan(moved);
	expect(problems).toEqual([]);
	await cockpit.save();
});
