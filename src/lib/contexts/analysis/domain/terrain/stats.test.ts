// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { climbCategory, climbStatistics, fietsIndex, steepestWindow } from './stats';

describe('climbStatistics', () => {
	it('measures a uniform ten percent climb exactly on the grid', () => {
		const dist = Array.from({ length: 101 }, (_, i) => i * 10);
		const ele = dist.map((d) => d / 10);
		const stats = climbStatistics(dist, ele, 0, 100, 10);
		expect(stats.lengthM).toBe(1000);
		expect(stats.net).toBe(100);
		expect(stats.gain).toBe(100);
		expect(stats.loss).toBe(0);
		expect(stats.avgGrade).toBeCloseTo(10, 10);
		// 1000 m at 10% scores 10000: a Cat 4 climb worth exactly one FIETS point.
		expect(stats.category).toBe('Cat 4');
		expect(stats.fiets).toBe(1);
	});

	it('finds the steepest fixed-length window wherever it sits', () => {
		const dist = Array.from({ length: 101 }, (_, i) => i * 10);
		// 500 m at 10%, then 500 m at 20%.
		const ele = dist.map((d) => (d <= 500 ? d / 10 : 50 + (d - 500) / 5));
		const stats = climbStatistics(dist, ele, 0, 100, 10);
		expect(stats.steepest100?.grade).toBeCloseTo(20, 10);
		expect(stats.steepest100?.startM).toBe(500);
		expect(stats.steepest100?.endM).toBe(600);
		expect(stats.steepest500?.grade).toBeCloseTo(20, 10);
		expect(stats.steepest1000?.grade).toBeCloseTo(15, 10);
	});

	it('leaves windows null when the climb is shorter than the window', () => {
		const dist = Array.from({ length: 51 }, (_, i) => i * 10);
		const ele = dist.map((d) => d / 10);
		expect(steepestWindow(dist, ele, 0, 50, 1000, 10)).toBeNull();
		const stats = climbStatistics(dist, ele, 0, 50, 10);
		expect(stats.steepest100).not.toBeNull();
		expect(stats.steepest500).not.toBeNull();
		expect(stats.steepest1000).toBeNull();
	});
});

describe('climbCategory', () => {
	it('places the Strava-style thresholds exactly', () => {
		const at = (lengthM: number, grade: number) => climbCategory(lengthM, grade);
		expect(at(1000, 80)).toBe('HC');
		expect(at(1000, 79.999)).toBe('Cat 1');
		expect(at(1000, 64)).toBe('Cat 1');
		expect(at(1000, 63.999)).toBe('Cat 2');
		expect(at(1000, 32)).toBe('Cat 2');
		expect(at(1000, 31.999)).toBe('Cat 3');
		expect(at(1000, 16)).toBe('Cat 3');
		expect(at(1000, 15.999)).toBe('Cat 4');
		expect(at(1000, 8)).toBe('Cat 4');
		expect(at(1000, 7.999)).toBeNull();
	});
});

describe('fietsIndex', () => {
	it('squares the gain over ten times the length', () => {
		expect(fietsIndex(300, 5000)).toBeCloseTo(1.8, 10);
		expect(fietsIndex(1000, 10000)).toBeCloseTo(10, 10);
	});
});
