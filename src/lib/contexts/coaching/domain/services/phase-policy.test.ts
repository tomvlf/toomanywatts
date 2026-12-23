// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { phaseOnDate, phaseOnWeek, taperDays, type PhaseSeason } from './phase-policy';

// An 84-day horizon at priority B: the taper is a rounded quarter capped at 7 days.
const season: PhaseSeason = {
	startDate: '2026-12-21',
	goal: { date: '2027-03-15', priority: 'B' },
	periodization: 'linear'
};

describe('phase policy', () => {
	it('limits the taper to a rounded quarter of the horizon, capped and floored', () => {
		expect(taperDays(season)).toBe(7);
		const short: PhaseSeason = { ...season, goal: { date: '2027-01-04', priority: 'B' } };
		expect(taperDays(short)).toBe(4);
		const tiny: PhaseSeason = { ...season, goal: { date: '2026-12-23', priority: 'B' } };
		expect(taperDays(tiny)).toBe(1);
	});

	it('classifies a date by its distance to the goal day', () => {
		// Linear shares of the 77 pre-taper days: base 45%, threshold 35%, race 20%.
		expect(phaseOnDate(season, '2026-12-21')).toBe('base');
		expect(phaseOnDate(season, addDays(season.startDate, 35))).toBe('build');
		expect(phaseOnDate(season, addDays(season.startDate, 62))).toBe('peak');
		// Every fourth week is a routine recovery week before the taper.
		expect(phaseOnDate(season, addDays(season.startDate, 21))).toBe('recovery');
		// The taper overrides the template over its last days.
		expect(phaseOnDate(season, addDays(season.goal.date, -7))).toBe('taper');
		expect(phaseOnDate(season, addDays(season.goal.date, -8))).toBe('peak');
	});

	it('keeps short horizons in base until the taper', () => {
		const short: PhaseSeason = { ...season, goal: { date: '2027-01-04', priority: 'B' } };
		expect(phaseOnDate(short, short.startDate)).toBe('base');
		expect(phaseOnDate(short, addDays(short.goal.date, -4))).toBe('taper');
	});

	it('labels a week taper when any of its days is in the taper', () => {
		expect(phaseOnWeek(season, '2026-12-21', '2026-12-27', 'UTC')).toBe('base');
		expect(phaseOnWeek(season, '2027-03-08', '2027-03-14', 'UTC')).toBe('taper');
		// A week starting in the peak share but touching the taper uses taper limits.
		expect(phaseOnDate(season, '2027-03-04')).toBe('peak');
		expect(phaseOnWeek(season, '2027-03-04', '2027-03-10', 'UTC')).toBe('taper');
		// Otherwise the week takes the phase at its start date.
		expect(phaseOnWeek(season, '2027-03-01', '2027-03-07', 'UTC')).toBe('peak');
	});
});
