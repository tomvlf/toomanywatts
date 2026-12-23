// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	combinedSource,
	classifyTrainingStatus,
	formGauges,
	gaugeArc,
	gaugePoint,
	leftOutNote,
	pmcWindow
} from './form-gauges';

const day = (n: number, ctl: number | null, atl: number | null = ctl, tsb: number | null = 0) => ({
	day: n,
	ctl,
	atl,
	tsb
});

describe('pmcWindow', () => {
	const series = [
		{ method: 'TSS', days: [day(100, 10), day(150, 20), day(199, 30), day(200, 31)] },
		{ method: 'hrTSS', days: [day(50, 5)] }
	];

	it('keeps the days of the range up to today and drops series left empty', () => {
		expect(pmcWindow(series, '6w', 200)).toEqual([
			{ method: 'TSS', days: [day(199, 30), day(200, 31)] }
		]);
	});

	it('keeps every day for All, and nothing after today', () => {
		expect(pmcWindow(series, 'all', 199).map((entry) => entry.days.length)).toEqual([3, 1]);
	});

	it('is empty when nothing falls in the range', () => {
		expect(pmcWindow(series, '6w', 400)).toEqual([]);
	});
});

describe('formGauges', () => {
	it('reads the newest day: fitness trend, form share and fatigue ratio', () => {
		const days = [day(1, 40, 40, 0), day(8, 45, 40, 8)];
		const { fitness, form, fatigue } = formGauges(days);
		// +5 over the week: building, on a scale up to 50.
		expect(fitness).toMatchObject({ value: 45, position: 0.9, status: 'Building' });
		// 8 / 45 = 17.8% of fitness: fresh.
		expect(form).toMatchObject({ value: 8, status: 'Fresh' });
		expect(form.position).toBeCloseTo((17.78 + 50) / 90, 3);
		// 40 / 45 = 0.89: balanced.
		expect(fatigue).toMatchObject({ value: 40, status: 'Balanced' });
		expect(fatigue.position).toBeCloseTo(0.444, 3);
	});

	it('names every band at its edges', () => {
		const status = (tsb: number, atl = 100) => {
			const { form, fatigue } = formGauges([day(1, 100, atl, tsb)]);
			return [form.status, fatigue.status];
		};
		expect(status(-31)).toEqual(['High risk', 'Balanced']);
		expect(status(-30)).toEqual(['Optimal training', 'Balanced']);
		expect(status(-10)).toEqual(['Grey zone', 'Balanced']);
		expect(status(5)).toEqual(['Fresh', 'Balanced']);
		expect(status(20)).toEqual(['Transition', 'Balanced']);
		expect(status(0, 79)[1]).toBe('Recovered');
		expect(status(0, 130)[1]).toBe('High');
		expect(status(0, 150)[1]).toBe('Very high');
	});

	it('calls a ramp over 8 a week fast, within ±1 steady and below declining', () => {
		const trend = (from: number, to: number) =>
			formGauges([day(1, from), day(8, to)]).fitness.status;
		expect([trend(40, 49), trend(40, 41), trend(40, 38)]).toEqual([
			'Building fast',
			'Steady',
			'Declining'
		]);
	});

	it('shows no marker or status without the values they need', () => {
		expect(formGauges([])).toMatchObject({
			fitness: { value: null, position: null, status: null },
			form: { value: null, position: null, status: null },
			fatigue: { value: null, position: null, status: null }
		});
		// No week-old day: no trend. Fitness under 5: form and fatigue have nothing to be relative to.
		expect(formGauges([day(1, 0, 5, -5)])).toMatchObject({
			fitness: { value: 0, position: 0, status: null },
			form: { value: -5, position: null, status: null },
			fatigue: { value: 5, position: null, status: null }
		});
		expect(formGauges([day(1, 4.9, 20, -15)]).form.status).toBeNull();
		expect(formGauges([day(1, 5, 20, -15)]).form.status).toBe('High risk');
	});

	it('lays the bands end to end over the whole scale', () => {
		const { form, fatigue } = formGauges([day(1, 50)]);
		for (const bands of [form.bands, fatigue.bands]) {
			expect(bands[0]!.from).toBe(0);
			expect(bands.at(-1)!.to).toBe(1);
			for (let i = 1; i < bands.length; i++) expect(bands[i]!.from).toBe(bands[i - 1]!.to);
		}
	});
});

describe('gauge geometry', () => {
	it('opens at the bottom: starts lower left, tops out in the middle, ends lower right', () => {
		expect(gaugePoint(0)).toEqual({ x: 21.72, y: 78.28 });
		expect(gaugePoint(0.5)).toEqual({ x: 50, y: 10 });
		expect(gaugePoint(1)).toEqual({ x: 78.28, y: 78.28 });
	});

	it('uses the large arc flag only past 180 degrees', () => {
		expect(gaugeArc(0, 0.5)).toBe('M 21.72 78.28 A 40 40 0 0 1 50 10');
		expect(gaugeArc(0, 1)).toContain(' 0 1 1 ');
	});
});

describe('combinedSource', () => {
	const label = (id: string) => id[0].toUpperCase() + id.slice(1);
	it('names every sport and load method the all-sports chart added up', () => {
		expect(combinedSource(['ride'], ['powerTSS'], label)).toBe('Ride load (powerTSS)');
		expect(combinedSource(['ride', 'run'], ['hrTSS', 'powerTSS', 'rTSS'], label)).toBe(
			'Ride and Run load (hrTSS, powerTSS and rTSS)'
		);
	});
});

describe('leftOutNote', () => {
	it('stays empty when no activity was left out', () => {
		expect(leftOutNote(undefined)).toBe('');
		expect(leftOutNote(0)).toBe('');
	});

	it('names the count, singular or plural', () => {
		expect(leftOutNote(1)).toBe('without 1 activity that has no load');
		expect(leftOutNote(3)).toBe('without 3 activities that have no load');
	});
});

describe('classifyTrainingStatus', () => {
	it('needs fitness, fatigue and form', () => {
		expect(classifyTrainingStatus(null, 100, 0, null)).toBeNull();
		expect(classifyTrainingStatus(100, null, 0, null)).toBeNull();
		expect(classifyTrainingStatus(100, 100, null, null)).toBeNull();
	});

	it('calls very low fitness detrained', () => {
		expect(classifyTrainingStatus(5, 5, 0, null)?.status).toBe('detrained');
	});

	it('calls very high fatigue overreaching', () => {
		// Fatigue twice fitness with form at -30.
		expect(classifyTrainingStatus(100, 200, -30, 100)?.status).toBe('overreaching');
	});

	it('calls clearing fatigue with improving form recovering', () => {
		// Fatigue at half of fitness, form +15, fitness down over the week.
		expect(classifyTrainingStatus(100, 50, 15, 110)?.status).toBe('recovering');
	});

	it('calls high fitness with low fatigue peaking', () => {
		expect(classifyTrainingStatus(100, 50, 8, 100)?.status).toBe('peaking');
	});

	it('calls a rising week building', () => {
		expect(classifyTrainingStatus(100, 100, 0, 90)?.status).toBe('building');
	});

	it('calls a gentle rise from a low base rebuilding', () => {
		// +0.5 over the week from a fitness under 30.
		expect(classifyTrainingStatus(20, 20, 0, 19.5)?.status).toBe('rebuilding');
	});

	it('keeps a steady week maintaining', () => {
		expect(classifyTrainingStatus(100, 100, 0, 100)?.status).toBe('maintaining');
	});
});
