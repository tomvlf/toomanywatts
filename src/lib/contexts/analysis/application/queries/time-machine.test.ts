// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { registerSports, SPORTS, type SportRegistry } from '$lib/shared-kernel/sports';
import { fixedClock } from '$lib/shared-kernel/types';
import belgianClimbs from '../../data/climbs/be.json';
import frenchClimbs from '../../data/climbs/fr.json';
import { MemoryRecordingRepository, MemoryThresholdHistoryRepository } from '../../domain/memory';
import type { Recording } from '../../domain/model';
import type { ThresholdEntry } from '../../domain/thresholds';
import {
	effortScale,
	figuresOn,
	firstKnownDay,
	fitnessOn,
	hasEffortScale,
	holdTime,
	hoursOn,
	knownOn,
	loadOn,
	placesFor,
	placeSeconds,
	quickDays,
	readTimeMachine,
	sideOn,
	type TimeMachine
} from './time-machine';

const DAY = 86_400_000;
const TODAY = 20_000;
const at = (day: number) => day * DAY + 9 * 3_600_000;

let count = 0;
const ride = (day: number, more: Partial<Recording> = {}): Recording => ({
	id: `r${count++}`,
	sport: 'ride',
	recordedAt: at(day),
	durationMinutes: 60,
	tss: 60,
	loadMethod: 'powerTSS',
	...more
});
const curve = (values: Record<number, number>) =>
	Object.entries(values).map(([seconds, value]) => ({ seconds: Number(seconds), value }));
const power = (values: Record<number, number>): Partial<Recording> => ({
	performance: { powerCurve: curve(values), tss: 60, loadMethod: 'powerTSS' }
});
const pace = (values: Record<number, number>): Partial<Recording> => ({
	sport: 'run',
	loadMethod: 'rTSS',
	performance: { paceCurve: curve(values), tss: 60, loadMethod: 'rTSS' }
});
const entry = (day: number, values: Partial<ThresholdEntry>, sport = 'ride'): ThresholdEntry => ({
	id: `${sport}:${day}`,
	sport,
	effectiveFrom: day * DAY,
	ftp: null,
	paceSeconds: null,
	hr: null,
	enteredAt: 0,
	...values
});
async function read(
	recordings: Recording[],
	entries: ThresholdEntry[] = [],
	registry?: SportRegistry
): Promise<TimeMachine> {
	const result = await readTimeMachine(
		new MemoryRecordingRepository(recordings),
		new MemoryThresholdHistoryRepository(entries),
		fixedClock(at(TODAY)),
		registry
	)();
	if (!result.ok) throw new Error(result.error);
	return result.value;
}
/** A ride every other day for longer than the page looks back. */
const longPast = Array.from({ length: 240 }, (_, index) => ride(TODAY - 2 * index));

describe('one read', () => {
	it('has no earlier day without any history', async () => {
		const data = await read([]);
		expect(data).toMatchObject({ today: TODAY, from: TODAY, weights: [] });
		expect(firstKnownDay(data, 'ride')).toBeNull();
		expect(quickDays(data)).toEqual({ yearAgo: null, best: null, monthAgo: null });
	});
	it('goes back a year, and to the first fitness if that is later', async () => {
		expect((await read(longPast)).from).toBe(TODAY - 365);
		expect((await read([ride(TODAY - 50)])).from).toBe(TODAY - 50);
	});
	it('starts at the first known sport when nothing scores a load', async () => {
		const data = await read([], [entry(TODAY - 20, { ftp: 250 })]);
		expect(data.from).toBe(TODAY - 20);
		expect(fitnessOn(data, TODAY)).toBeNull();
	});
	it('leaves out simulated, undated and future recordings', async () => {
		const bests = power({ 60: 900, 1200: 400 });
		const data = await read([
			ride(TODAY - 40, power({ 60: 400, 1200: 250 })),
			ride(TODAY - 3, { ...bests, simulated: true }),
			ride(TODAY, { ...bests, recordedAt: null }),
			ride(TODAY + 2, bests)
		]);
		expect(sideOn(data, 'ride', TODAY).bests).toEqual([
			{ seconds: 60, output: 400 },
			{ seconds: 1200, output: 250 }
		]);
		expect(data.days.at(-1)).toMatchObject({ day: TODAY, minutes: 0 });
	});
	it('keeps the efforts a day at the edge of the year still counts', async () => {
		const data = await read([
			...longPast,
			ride(TODAY - 365 - 89, power({ 60: 450, 1200: 260 })),
			ride(TODAY - 365 - 90, power({ 60: 999, 1200: 500 }))
		]);
		expect(sideOn(data, 'ride', TODAY - 365).bests).toEqual([
			{ seconds: 60, output: 450 },
			{ seconds: 1200, output: 260 }
		]);
	});
	it('reports a history it cannot read', async () => {
		const broken = new MemoryRecordingRepository();
		broken.list = () => Promise.reject(new Error('locked'));
		const result = await readTimeMachine(
			broken,
			new MemoryThresholdHistoryRepository(),
			fixedClock(at(TODAY))
		)();
		expect(result).toEqual({ ok: false, error: 'Cannot read your past: Error: locked' });
	});
});

describe('one day', () => {
	it('never uses a later threshold, and borrows only a missing weight from today', async () => {
		const data = await read(longPast, [
			entry(TODAY - 100, { ftp: 240 }),
			entry(TODAY - 10, { ftp: 260, weightKg: 72 })
		]);
		expect(sideOn(data, 'ride', TODAY - 101)).toMatchObject({ threshold: null, curve: null });
		expect(sideOn(data, 'ride', TODAY - 11)).toMatchObject({
			threshold: 240,
			weightKg: 72,
			todaysWeight: true
		});
		expect(sideOn(data, 'ride', TODAY)).toMatchObject({
			threshold: 260,
			weightKg: 72,
			todaysWeight: false
		});
	});
	it('takes the weight from an entry of any sport', async () => {
		const data = await read(longPast, [
			entry(TODAY - 30, { paceSeconds: 300, weightKg: 70 }, 'run'),
			entry(TODAY - 60, { ftp: 250, weightKg: 74 })
		]);
		expect(sideOn(data, 'ride', TODAY).weightKg).toBe(70);
		expect(sideOn(data, 'ride', TODAY - 31).weightKg).toBe(74);
	});
	it('knows a sport by a best of 20 minutes, for as long as that counts', async () => {
		const data = await read([
			...longPast,
			ride(TODAY - 200, power({ 60: 500, 1200: 250 })),
			ride(TODAY - 20, power({ 60: 500, 300: 300 }))
		]);
		const past = data.sports.ride!;
		expect(knownOn(past, TODAY - 201)).toBe(false);
		expect(knownOn(past, TODAY - 200)).toBe(true);
		expect(knownOn(past, TODAY - 111)).toBe(true);
		expect(knownOn(past, TODAY - 110)).toBe(false);
		// Five minutes alone do not carry a climb or an hour.
		expect(sideOn(data, 'ride', TODAY).curve).toBeNull();
		expect(firstKnownDay(data, 'ride')).toBe(TODAY - 200);
		expect(firstKnownDay(data, 'run')).toBeNull();
	});
	it('knows run efforts as speed, from one minute up', async () => {
		const data = await read([ride(TODAY - 5, pace({ 30: 150, 60: 200, 1200: 250 }))]);
		expect(sideOn(data, 'run', TODAY).bests).toEqual([
			{ seconds: 60, output: 5 },
			{ seconds: 1200, output: 4 }
		]);
	});
	it('says a day is not known to a sport first known today', async () => {
		const data = await read(longPast, [entry(TODAY, { ftp: 250 })]);
		expect(firstKnownDay(data, 'ride')).toBeNull();
		expect(knownOn(data.sports.ride!, TODAY)).toBe(true);
	});
});

describe('hours a week', () => {
	const everyDay = Array.from({ length: 60 }, (_, index) => ride(TODAY - index));
	it('is the mean of 28 days of every sport', async () => {
		expect(hoursOn(await read(everyDay), TODAY)).toBe(7);
		const withRuns = [...everyDay, ride(TODAY, { sport: 'run', durationMinutes: 240 })];
		expect(hoursOn(await read(withRuns), TODAY)).toBe(8);
	});
	it('is unknown while the history is shorter than that', async () => {
		const data = await read(everyDay);
		expect(hoursOn(data, TODAY - 59 + 27)).toBe(7);
		expect(hoursOn(data, TODAY - 59 + 26)).toBeNull();
	});
	it('reaches past the first day of the year', async () => {
		expect(hoursOn(await read(longPast), TODAY - 365)).toBe(3.5);
	});
	it('is unknown when an activity has no duration', async () => {
		const data = await read([
			...everyDay,
			ride(TODAY - 10, { durationMinutes: null }),
			ride(TODAY - 10)
		]);
		expect(hoursOn(data, TODAY)).toBeNull();
		expect(hoursOn(data, TODAY - 11)).toBe(7);
	});
});

describe('the numbers', () => {
	it('gives a ride seven rows, on today’s weight before the first one', async () => {
		const data = await read(
			[ride(TODAY - 9, power({ 5: 900, 60: 500 }))],
			[entry(TODAY - 9, { ftp: 250 }), entry(TODAY - 2, { weightKg: 80 })]
		);
		const values = (day: number) =>
			figuresOn(data, 'ride', sideOn(data, 'ride', day)).map(({ value }) => value);
		expect(values(TODAY).slice(1)).toEqual([null, 250, 3.125, 900, 500, null]);
		expect(values(TODAY - 9).slice(1)).toEqual([null, 250, 3.125, 900, 500, null]);
	});
	it('gives a run its pace and three bests as speed', async () => {
		const data = await read(
			[ride(TODAY - 9, pace({ 60: 200, 300: 250 }))],
			[entry(TODAY - 9, { paceSeconds: 320 }, 'run')]
		);
		const rows = figuresOn(data, 'run', sideOn(data, 'run', TODAY));
		expect(rows.map(({ kind }) => kind)).toEqual([
			'fitness',
			'hours',
			'threshold',
			'best',
			'best',
			'best'
		]);
		expect(rows.slice(2).map(({ value }) => value)).toEqual([3.125, 5, 4, null]);
	});
});

describe('the quick days', () => {
	it('finds the fittest day at least a month ago', async () => {
		const camp = Array.from({ length: 14 }, (_, index) => ride(TODAY - 120 + index, { tss: 200 }));
		const lately = Array.from({ length: 14 }, (_, index) => ride(TODAY - index, { tss: 400 }));
		expect(quickDays(await read([...longPast, ...camp, ...lately]))).toEqual({
			yearAgo: TODAY - 365,
			best: TODAY - 107,
			monthAgo: TODAY - 30
		});
	});
	it('has none before the history starts', async () => {
		expect(quickDays(await read([ride(TODAY - 29)]))).toEqual({
			yearAgo: null,
			best: null,
			monthAgo: null
		});
	});
});

describe('climbs and races', () => {
	it('takes lengths and gains from the climb catalogue', () => {
		const catalogue = [...frenchClimbs, ...belgianClimbs] as readonly {
			id: string;
			name: string;
			lengthM: number;
			published?: { gainM?: number };
		}[];
		const climbs = placesFor('ride').filter(({ climbId }) => climbId);
		expect(climbs).toHaveLength(4);
		for (const place of climbs) {
			const climb = catalogue.find(({ id }) => id === place.climbId);
			expect(climb).toMatchObject({ name: place.name, lengthM: place.metres });
			// The Mur de Huy has no published gain.
			if (place.id !== 'huy') expect(climb!.published?.gainM).toBe(place.up);
		}
	});
	const minutes = (data: TimeMachine, sport: string, day = TODAY) =>
		placesFor(sport).map((place) => {
			const seconds = placeSeconds(data.sports[sport]!, sideOn(data, sport, day), place);
			return seconds === null ? null : Math.round(seconds / 60);
		});
	it('estimates the climbs from threshold and weight', async () => {
		const data = await read(
			[ride(TODAY - 5, power({ 5: 950, 60: 520, 300: 325, 1200: 277 }))],
			[entry(TODAY - 5, { ftp: 263, weightKg: 72.6 })]
		);
		expect(minutes(data, 'ride')).toEqual([94, 64, 70, 6, 63]);
	});
	it('needs a weight for a ride and none for a run', async () => {
		const data = await read(
			[ride(TODAY - 50)],
			[
				entry(TODAY - 50, { ftp: 263 }),
				entry(TODAY - 10, { weightKg: 72.6 }),
				entry(TODAY - 50, { paceSeconds: 300 }, 'run')
			]
		);
		// The first weight is from ten days ago: before it, today's stands in.
		expect(minutes(data, 'ride', TODAY - 11)).toEqual([94, 64, 70, null, 63]);
		const none = await read([ride(TODAY - 50)], [entry(TODAY - 50, { ftp: 263 })]);
		expect(minutes(none, 'ride').every((value) => value === null)).toBe(true);
		// An hour alone says nothing about five minutes uphill.
		expect(minutes(data, 'ride')).toEqual([94, 64, 70, null, 63]);
		expect(minutes(data, 'run', TODAY - 11)).toEqual([null, null, 109, 228]);
		expect(minutes(data, 'run', TODAY - 51)).toEqual([null, null, null, null]);
	});
	it('has none for a sport nobody chose roads for', () => {
		expect(placesFor('ski')).toEqual([]);
	});
});

describe('the effort scale', () => {
	it('runs from very easy to the best sprint for a ride', async () => {
		const scale = async (sprint: number) => {
			const data = await read(
				[ride(TODAY - 5, power({ 5: sprint }))],
				[entry(TODAY - 5, { ftp: 200 })]
			);
			return effortScale(data.sports.ride!, sideOn(data, 'ride', TODAY))!;
		};
		const { zones, edges } = await scale(900);
		expect(zones).toHaveLength(7);
		expect(edges.map(Math.round)).toEqual([56, 110, 151, 181, 211, 241, 301, 900]);
		expect((await scale(150)).edges.at(-1)).toBe(400);
	});
	it('runs from slow to fast for a run', async () => {
		const data = await read([], [entry(TODAY - 5, { paceSeconds: 300 }, 'run')]);
		const { edges } = effortScale(data.sports.run!, sideOn(data, 'run', TODAY))!;
		expect(edges.map((speed) => Math.round(1000 / speed))).toEqual([
			495, 387, 342, 318, 300, 291, 270, 174
		]);
	});
	it('needs a threshold today', async () => {
		const data = await read([ride(TODAY - 5, power({ 1200: 250 }))]);
		const now = sideOn(data, 'ride', TODAY);
		expect(now.curve).not.toBeNull();
		expect(effortScale(data.sports.ride!, now)).toBeNull();
		expect(holdTime(now.curve!, 250)).toEqual({ kind: 'about', seconds: 1200 });
	});
});

it('takes in a sport added later, without roads or zones it does not have', async () => {
	const added = registerSports({ ...SPORTS.run!, id: 'ski', label: 'Ski' });
	if (!added.ok) throw new Error(added.error);
	const data = await read(
		[ride(TODAY - 5, { ...pace({ 60: 200, 1200: 250 }), sport: 'ski' })],
		[entry(TODAY - 5, { paceSeconds: 260 }, 'ski')],
		added.value
	);
	const past = data.sports.ski!;
	const now = sideOn(data, 'ski', TODAY);
	expect(fitnessOn(data, TODAY)).toBeGreaterThan(0);
	expect(now.curve).not.toBeNull();
	expect(placesFor('ski')).toEqual([]);
	expect(hasEffortScale(past, added.value)).toBe(false);
	expect(effortScale(past, now, added.value)).toBeNull();
	expect(hasEffortScale(data.sports.ride!)).toBe(true);
	expect(hasEffortScale(data.sports.run!)).toBe(true);
	expect(hasEffortScale(past)).toBe(false);
});

describe('the bottles', () => {
	it('carries form per day beside fitness', async () => {
		const data = await read(longPast);
		const today = data.days.at(-1)!;
		expect(today.fitness).toBeGreaterThan(0);
		expect(today.form).not.toBeNull();
		expect(loadOn(data, today.day)).toEqual({ fitness: today.fitness, form: today.form });
	});
	it('is null outside the read history and null-valued without a load', async () => {
		const data = await read([ride(TODAY)]);
		expect(loadOn(data, TODAY - 30)).toBeNull();
		const first = data.days[0]!;
		expect(loadOn(data, first.day)).toEqual({ fitness: first.fitness, form: first.form });
	});
});
