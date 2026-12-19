// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { CourseProfile } from '../../domain/course-ride';
import { RideCourse, type CourseSnapshot } from './RideCourse';

const course: CourseProfile = {
	source: { kind: 'climb', id: 'c1' },
	name: 'Kemmelberg',
	lengthM: 1000,
	points: Array.from({ length: 101 }, (_, i) => ({ d: i * 10, alt: i, grade: i < 50 ? 0 : 8 }))
};

function harness(answer: (grade: number) => Result<void> = () => ok(undefined)) {
	let time = 0;
	const sent: number[] = [];
	const seen: CourseSnapshot[] = [];
	const run = RideCourse(
		course,
		{ now: () => time },
		async (grade) => {
			sent.push(grade);
			return answer(grade);
		},
		(snapshot) => seen.push(snapshot)
	);
	if (!run.ok) throw new Error(run.error);
	return {
		run: run.value,
		sent,
		seen,
		async second(speed: number | null) {
			time += 1000;
			run.value.tick(speed);
			await Promise.resolve();
			await Promise.resolve();
		},
		at: (ms: number) => (time = ms)
	};
}

it('sends the flat start, then the scaled climb once the rider reaches it', async () => {
	const h = harness();
	await Promise.resolve();
	expect(h.sent).toEqual([0]);
	for (let s = 0; s < 60; s++) await h.second(36);
	expect(h.sent.at(-1)).toBe(4);
	expect(h.run.snapshot()).toMatchObject({ distanceM: 600, grade: 8, difficulty: 50 });
});

it('holds the position without a speed reading', async () => {
	const h = harness();
	for (let s = 0; s < 10; s++) await h.second(null);
	expect(h.run.snapshot().distanceM).toBe(0);
});

it('sends a difficulty change at once', async () => {
	const h = harness();
	for (let s = 0; s < 60; s++) await h.second(36);
	expect(h.run.harder()).toEqual({ ok: true, value: undefined });
	await Promise.resolve();
	expect(h.sent.at(-1)).toBe(4.8);
	expect(h.run.snapshot().difficulty).toBe(60);
});

it('reports a refused grade and retries it no sooner than 3 s later', async () => {
	const h = harness(() => err('Trainer refused the slope.'));
	await Promise.resolve();
	expect(h.run.snapshot().trainer).toEqual({ sent: null, error: 'Trainer refused the slope.' });
	await h.second(36);
	await h.second(36);
	expect(h.sent).toHaveLength(1);
	await h.second(36);
	expect(h.sent).toHaveLength(2);
});

it('finishes at the end and stops publishing once stopped', async () => {
	const h = harness();
	for (let s = 0; s < 101; s++) await h.second(36);
	expect(h.run.snapshot().done).toBe(true);
	const count = h.seen.length;
	h.run.stop();
	await h.second(36);
	expect(h.seen).toHaveLength(count);
});

it('sends no grade when shifting holds the trainer, but still moves and reports the target', async () => {
	let time = 0;
	const sent: number[] = [];
	const run = RideCourse(
		course,
		{ now: () => time },
		async (grade) => {
			sent.push(grade);
			return ok(undefined);
		},
		() => {},
		false
	);
	if (!run.ok) throw new Error(run.error);
	for (let s = 0; s < 60; s++) {
		time += 1000;
		run.value.tick(36);
	}
	run.value.harder();
	await Promise.resolve();
	expect(sent).toEqual([]);
	expect(run.value.snapshot()).toMatchObject({ distanceM: 600, grade: 8, difficulty: 60 });
	expect(run.value.snapshot().target).toBe(4.8);
});

it('reports a trainer link that throws as a refusal', async () => {
	const h = harness(() => {
		throw new Error('GATT disconnected');
	});
	await Promise.resolve();
	await Promise.resolve();
	expect(h.run.snapshot().trainer.sent).toBeNull();
	expect(h.run.snapshot().trainer.error).toContain('GATT disconnected');
});

it('makes the course easier in steps of ten', () => {
	const h = harness();
	expect(h.run.easier()).toEqual({ ok: true, value: undefined });
	expect(h.run.snapshot().difficulty).toBe(40);
});
