// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	addDays,
	daysBetween,
	decide,
	handledAs,
	IMPORT_RULES,
	isDay,
	isStoredHere,
	localDay,
	monthsBetween,
	resumeFrom,
	storedActivities,
	windowFrom,
	type ImportState,
	type RemoteActivity
} from './history';

describe('days', () => {
	it('accepts real calendar days only', () => {
		expect(isDay('2026-02-28')).toBe(true);
		expect(isDay('2026-02-30')).toBe(false);
		expect(isDay('2026-2-3')).toBe(false);
	});
	it('adds days across months, years and daylight saving', () => {
		expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
		expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
		expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
	});
	it('reads the local day of an instant', () => {
		const at = new Date(2026, 0, 5, 23, 30).getTime();
		expect(localDay(at)).toBe('2026-01-05');
	});
	it('counts whole calendar months, and only once their day has passed', () => {
		expect(monthsBetween('2012-07-18', '2026-12-31')).toBe(173);
		expect(monthsBetween('2012-07-18', '2019-07-03')).toBe(83);
		expect(monthsBetween('2012-07-18', '2019-07-18')).toBe(84);
		expect(monthsBetween('2026-01-01', '2026-01-31')).toBe(0);
		expect(monthsBetween('2026-01-01', '2026-02-01')).toBe(1);
		expect(monthsBetween('2026-01-31', '2026-02-28')).toBe(0);
		expect(monthsBetween('2026-05-10', '2026-01-01')).toBe(0);
		expect(monthsBetween('2026-01-01', '2026-01-01')).toBe(0);
	});
	it('counts days between calendar days, never negative', () => {
		expect(daysBetween('2026-01-01', '2026-01-31')).toBe(30);
		expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
		expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2);
		expect(daysBetween('2026-05-10', '2026-01-01')).toBe(0);
		expect(daysBetween('2026-01-01', '2026-01-01')).toBe(0);
	});
	it('cuts history into 90-day windows that end today, and honors a custom size', () => {
		expect(windowFrom('2026-01-01', '2026-12-17')).toEqual({
			oldest: '2026-01-01',
			newest: '2026-03-31'
		});
		expect(windowFrom('2026-01-01', '2026-12-17', 31)).toEqual({
			oldest: '2026-01-01',
			newest: '2026-01-31'
		});
		expect(windowFrom('2026-12-10', '2026-12-17')).toEqual({
			oldest: '2026-12-10',
			newest: '2026-12-17'
		});
		expect(windowFrom('2026-12-18', '2026-12-17')).toBeNull();
	});
});

describe('resumeFrom', () => {
	const today = '2026-12-17';
	const state = {
		athleteId: 'i',
		from: '2026-01-01',
		next: '2026-03-01',
		seen: [],
		rules: IMPORT_RULES
	};
	const finished = { ...state, initial: false, next: '2026-12-18' };
	/** The same day to start and to stand at. */
	const both = (day: string) => ({ start: day, next: day });
	it('starts fresh, resumes, or reaches further back when asked', () => {
		expect(resumeFrom(null, '2026-06-01', today)).toEqual(both('2026-06-01'));
		expect(resumeFrom(state, '2026-01-01', today)).toEqual(both('2026-03-01'));
		expect(resumeFrom(state, '2025-06-01', today)).toEqual(both('2025-06-01'));
	});
	it('starts a week before the last day it did, never before its first day', () => {
		expect(resumeFrom(finished, '2026-01-01', today)).toEqual({
			start: '2026-12-11',
			next: '2026-12-18'
		});
		expect(resumeFrom({ ...finished, from: '2026-12-15' }, '2026-12-15', today).start).toBe(
			'2026-12-15'
		);
		// Three weeks away: the last day done was not over when it was listed.
		expect(resumeFrom({ ...finished, next: '2026-11-27' }, '2026-01-01', today)).toEqual({
			start: '2026-11-20',
			next: '2026-11-27'
		});
		// A clock that stood in the future leaves no gap.
		expect(resumeFrom({ ...finished, next: '2027-05-01' }, '2026-01-01', today)).toEqual({
			start: '2026-12-11',
			next: '2026-12-18'
		});
	});
	it('lists everything once more after the rules changed', () => {
		const old = { ...finished, rules: undefined };
		expect(resumeFrom(old, '2026-01-01', today)).toEqual(both('2026-01-01'));
	});
	it.each([
		['every morning', Array.from({ length: 15 }, (_, day) => day)],
		['mornings with three weeks away', [0, 1, 2, 23, 24, 45, 46]],
		['once a week', [0, 7, 14, 21, 28]]
	])('misses no evening ride when the app opens %s', (_, opens) => {
		const day = (n: number) => addDays('2026-12-01', n);
		const got = new Set<string>();
		let progress: ImportState = { ...state, initial: false, from: day(0), next: day(1) };
		for (const open of opens) {
			const { start } = resumeFrom(progress, day(0), day(open));
			for (let n = 0; n < open; n++) if (day(n) >= start) got.add(day(n));
			progress = { ...progress, next: day(open + 1) };
		}
		expect(got.size).toBe(opens.at(-1));
	});
});

describe('decide', () => {
	const row: RemoteActivity = {
		id: 'a1',
		startLocal: '2026-12-01T08:00:00',
		type: 'VirtualRide',
		name: 'Zwift',
		externalId: null,
		source: 'UPLOAD',
		fileType: 'fit'
	};
	const nothing = storedActivities([]);
	const here = storedActivities([
		{ id: 'x', startedAt: new Date(2026, 11, 1, 8).getTime(), sport: 'ride', named: true },
		{ id: 'y', startedAt: new Date(2026, 11, 2, 8).getTime(), sport: 'ride', named: false },
		{ id: 'z', startedAt: null, sport: 'ride', named: true }
	]);
	it('imports what this app sent from another device', () => {
		const own = { ...row, externalId: 'toomanywatts:elsewhere' };
		expect(decide(own, here)).toEqual({ kind: 'download' });
		// Older versions noted those as handled under the plain ID.
		expect(handledAs(own)).toBe('own:a1');
		expect(handledAs(row)).toBe('a1');
	});
	it('knows by start and sport what is here, and still fetches what lacks a title', () => {
		expect(isStoredHere(row, here)).toBe(true);
		expect(isStoredHere({ ...row, startLocal: '2026-12-01T08:00:01' }, here)).toBe(true);
		expect(isStoredHere({ ...row, startLocal: '2026-12-01T08:00:02' }, here)).toBe(false);
		expect(isStoredHere({ ...row, type: 'Run' }, here)).toBe(false);
		expect(isStoredHere({ ...row, type: 'Swim' }, here)).toBe(false);
		expect(isStoredHere({ ...row, startLocal: '2026-12-02T08:00:00' }, here)).toBe(false);
		expect(isStoredHere({ ...row, startLocal: '' }, here)).toBe(false);
	});
	it('imports recorded rides, runs and swims', () => {
		expect(decide(row, nothing)).toEqual({ kind: 'download' });
		expect(decide({ ...row, type: 'TrailRun' }, nothing)).toEqual({ kind: 'download' });
		expect(decide({ ...row, type: 'Swim' }, nothing)).toEqual({ kind: 'download' });
		expect(decide({ ...row, type: 'OpenWaterSwim' }, nothing)).toEqual({ kind: 'download' });
	});
	it('skips our own uploads, Strava stubs, other sports and manual entries', () => {
		const reasons = [
			{ ...row, externalId: 'toomanywatts:x' },
			{ ...row, source: 'STRAVA' },
			{ ...row, type: 'Hike' },
			{ ...row, type: null },
			{ ...row, fileType: null }
		].map((activity) => decide(activity, here));
		expect(reasons.every((decision) => decision.kind === 'skip')).toBe(true);
		expect(reasons.map((decision) => decision.kind === 'skip' && decision.reason)).toEqual([
			'Recorded in this app and uploaded from it.',
			'Strava activities cannot be downloaded through Intervals.icu.',
			'Only rides, runs, swims and rows are imported (this is Hike).',
			'Only rides, runs, swims and rows are imported (this is untyped).',
			'A manual entry without a recorded file.'
		]);
	});
});
