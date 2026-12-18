// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	advance,
	changeDifficulty,
	gradeAt,
	shouldSendGrade,
	startCourse,
	trainerGrade,
	type CourseProfile
} from './course-ride';
import { memoryCourseProfiles } from './ports';

/** 1 km: flat for 500 m, then 8 %. */
const course: CourseProfile = {
	source: { kind: 'route', id: 'r1' },
	name: 'Test',
	lengthM: 1000,
	points: Array.from({ length: 101 }, (_, i) => ({
		d: i * 10,
		alt: i <= 50 ? 0 : (i - 50) * 0.8,
		grade: i < 50 ? 0 : 8
	}))
};

const started = () => {
	const ride = startCourse(course);
	if (!ride.ok) throw new Error(ride.error);
	return ride.value;
};

describe('course ride', () => {
	it('starts at the foot with the default 50 % difficulty', () => {
		expect(started()).toEqual({ distanceM: 0, difficulty: 50, done: false });
	});

	it('refuses a course without a profile and a difficulty outside 0-100', () => {
		expect(startCourse({ ...course, points: [] }).ok).toBe(false);
		expect(startCourse(course, 120).ok).toBe(false);
		expect(startCourse(course, 12.5).ok).toBe(false);
	});

	it('moves by the measured speed and never without one', () => {
		const ride = advance(started(), course, 36, 2);
		expect(ride.distanceM).toBeCloseTo(20, 6);
		expect(advance(ride, course, null, 5)).toBe(ride);
		expect(advance(ride, course, 0, 5)).toBe(ride);
		expect(advance(ride, course, Number.NaN, 5)).toBe(ride);
	});

	it('stops at the end of the course exactly once', () => {
		const ride = advance(started(), course, 36, 1000);
		expect(ride).toMatchObject({ distanceM: 1000, done: true });
		expect(advance(ride, course, 36, 1)).toBe(ride);
	});

	it('interpolates the grade and scales it by difficulty', () => {
		expect(gradeAt(course, 495)).toBeCloseTo(4, 6);
		const climbing = advance(started(), course, 36, 70);
		expect(trainerGrade(climbing, course)).toBe(4);
		const full = changeDifficulty(climbing, 50);
		expect(full.ok && trainerGrade(full.value, course)).toBe(8);
	});

	it('limits a GPS spike to the trainer range and keeps difficulty inside 0-100', () => {
		const spike: CourseProfile = {
			...course,
			points: course.points.map((p) => ({ ...p, grade: 90 }))
		};
		const ride = changeDifficulty(started(), 100);
		expect(ride.ok && ride.value.difficulty).toBe(100);
		expect(ride.ok && trainerGrade(ride.value, spike)).toBe(40);
		const easiest = changeDifficulty(started(), -80);
		expect(easiest.ok && easiest.value.difficulty).toBe(0);
		expect(easiest.ok && trainerGrade(easiest.value, spike)).toBe(0);
	});

	it('sends a grade change of 0.3 % at once, a smaller one after 5 s, and waits 3 s after a refusal', () => {
		expect(shouldSendGrade(2, null, null, 0)).toBe(true);
		expect(shouldSendGrade(2.3, { grade: 2, at: 0 }, null, 100)).toBe(true);
		expect(shouldSendGrade(2.1, { grade: 2, at: 0 }, null, 100)).toBe(false);
		expect(shouldSendGrade(2.1, { grade: 2, at: 0 }, null, 5000)).toBe(true);
		expect(shouldSendGrade(2, { grade: 2, at: 0 }, null, 60_000)).toBe(false);
		expect(shouldSendGrade(5, null, 1000, 2000)).toBe(false);
		expect(shouldSendGrade(5, null, 1000, 4000)).toBe(true);
	});
});

describe('memory course profiles', () => {
	it('finds a course by kind and ID and refuses an unknown one', async () => {
		const profiles = memoryCourseProfiles([course]);
		expect(await profiles.load({ kind: 'route', id: 'r1' })).toEqual({ ok: true, value: course });
		expect(await profiles.load({ kind: 'climb', id: 'r1' })).toEqual({
			ok: false,
			error: 'This course is no longer stored.'
		});
	});
});
