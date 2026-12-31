// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	addDays,
	daysBetween,
	decide,
	isDay,
	localDay,
	monthsBetween,
	resumeFrom,
	windowFrom,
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
	const state = { athleteId: 'i', from: '2026-01-01', next: '2026-03-01', seen: [] };
	it('starts fresh, resumes, or reaches further back when asked', () => {
		expect(resumeFrom(null, '2026-06-01', '2026-12-17')).toBe('2026-06-01');
		expect(resumeFrom(state, '2026-01-01', '2026-12-17')).toBe('2026-03-01');
		expect(resumeFrom(state, '2025-06-01', '2026-12-17')).toBe('2025-06-01');
	});
	it('looks back a week after a finished import, never before its first day', () => {
		const done = { ...state, next: '2026-12-18' };
		expect(resumeFrom(done, '2026-01-01', '2026-12-17')).toBe('2026-12-11');
		expect(resumeFrom({ ...done, from: '2026-12-15' }, '2026-12-15', '2026-12-17')).toBe(
			'2026-12-15'
		);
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
	it('imports recorded rides and runs', () => {
		expect(decide(row)).toEqual({ kind: 'download' });
		expect(decide({ ...row, type: 'TrailRun' })).toEqual({ kind: 'download' });
	});
	it('skips our own uploads, Strava stubs, other sports and manual entries', () => {
		const reasons = [
			{ ...row, externalId: 'toomanywatts:x' },
			{ ...row, source: 'STRAVA' },
			{ ...row, type: 'Swim' },
			{ ...row, type: null },
			{ ...row, fileType: null }
		].map((activity) => decide(activity));
		expect(reasons.every((decision) => decision.kind === 'skip')).toBe(true);
		expect(reasons.map((decision) => decision.kind === 'skip' && decision.reason)).toEqual([
			'Recorded in this app and uploaded from it.',
			'Strava activities cannot be downloaded through Intervals.icu.',
			'Only rides and runs are imported (this is Swim).',
			'Only rides and runs are imported (this is untyped).',
			'A manual entry without a recorded file.'
		]);
	});
});
