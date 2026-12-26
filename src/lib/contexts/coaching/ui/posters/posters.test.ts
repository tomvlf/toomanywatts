// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GOAL_TEMPLATES } from '../../domain/services/goal-templates';
import { POSTER_ART } from './art';
import { POSTERS, planArt, posterFor, posterGoals, tone, type PosterId } from './poster';
import type { Shape } from '$lib/ui/poster/shapes';
import { WORLDS, finishShapes } from './worlds';

const css = readFileSync('src/routes/base.css', 'utf8');
const tokens = new Set([...css.matchAll(/--poster-([\w-]+):/g)].map((match) => match[1]!));
const ids = Object.keys(POSTERS) as PosterId[];
const paints = (shapes: readonly Shape[]) =>
	shapes.flatMap((shape) => [shape.fill, shape.stroke].filter((name) => name !== undefined));

describe('posterGoals', () => {
	it('puts your own route first, then a poster for every approved template, and no event last', () => {
		const goals = posterGoals(GOAL_TEMPLATES);
		expect(goals.map((goal) => goal.id)).toEqual(ids);
		expect(goals[0]).toMatchObject({ name: 'Your route', size: 'GPX', template: null });
		expect(goals.at(-1)).toMatchObject({ name: 'Get fitter', template: null });
		for (const template of GOAL_TEMPLATES) expect(posterFor(goals, template.id)).toBeDefined();
	});

	it('offers a faster aim on its event instead of a second poster', () => {
		const goals = posterGoals(GOAL_TEMPLATES);
		expect(goals[1]!.template?.id).toBe('gran-fondo');
		expect(goals[1]!.faster?.id).toBe('gran-fondo-perform');
		expect(posterFor(goals, 'gran-fondo-perform')).toBe(goals[1]);
		expect(goals.toSpliced(1, 1).every((goal) => goal.faster === null)).toBe(true);
	});

	it('still shows a template that has no art yet, under its own name', () => {
		const triathlon = { ...GOAL_TEMPLATES[0]!, id: 'triathlon', name: 'Triathlon' };
		const goals = posterGoals([...GOAL_TEMPLATES, triathlon]);
		expect(goals).toHaveLength(ids.length + 1);
		expect(goals.at(-2)).toMatchObject({ id: 'triathlon', name: 'Triathlon', size: '' });
		// A faster aim whose event is gone stands on its own rather than disappearing.
		expect(posterGoals([GOAL_TEMPLATES[1]!])[1]!.template?.id).toBe('gran-fondo-perform');
	});
});

it('gives a saved plan the art of its goal, and one without a known goal the art of its kind', () => {
	const art = (plan: Parameters<typeof planArt>[1]) => planArt(GOAL_TEMPLATES, plan);
	expect(art({ goalTemplateId: 'marathon', planningMode: 'goal-directed' })).toBe('marathon');
	expect(art({ goalTemplateId: 'gpx-route', planningMode: 'goal-directed' })).toBe('gpx-route');
	expect(art({ goalTemplateId: 'gone', planningMode: 'goal-directed' })).toBe('gran-fondo');
	expect(art({ planningMode: 'legacy' })).toBe('fitness');
	expect(art({})).toBe('fitness');
});

describe('poster art', () => {
	const phone = { w: 360, h: 260, u: 0.85, far: 120 };
	const desk = { w: 1100, h: 380, u: 1, far: 170 };
	const ground = { y: () => 200, free: () => true };

	it.each(ids)('%s paints only with tokens that base.css defines', (id) => {
		const world = WORLDS[id];
		const used = [
			...paints(POSTER_ART[id]),
			...[phone, desk].flatMap((view) => [
				...paints(world.back(view)),
				...paints(world.stand?.(view, ground) ?? [])
			]),
			...paints(finishShapes(world, 100, 100)),
			world.road,
			...[world.dashes, world.lanes].filter((name) => name !== undefined),
			...['sky', 'ink', 'glow', 'ground-1', 'ground-2', 'ground-3'].map((role) => tone(id, role))
		];
		expect(used.filter((name) => !tokens.has(name))).toEqual([]);
	});

	it.each(ids)('%s draws finite numbers at phone and desktop sizes', (id) => {
		const world = WORLDS[id];
		const drawn = [phone, desk].flatMap((view) => [
			...world.back(view),
			...(world.stand?.(view, ground) ?? [])
		]);
		expect(drawn.length).toBeGreaterThan(0);
		for (const shape of [...POSTER_ART[id], ...drawn])
			expect(`${shape.d} ${shape.transform ?? ''}`).not.toMatch(/NaN|undefined|Infinity/);
	});

	it('defines no poster token that nothing uses', () => {
		const used = new Set([
			'paper',
			'ink',
			...ids.flatMap((id) => [
				...paints(POSTER_ART[id]),
				...paints(WORLDS[id].back(desk)),
				...paints(WORLDS[id].stand?.(desk, ground) ?? []),
				...paints(finishShapes(WORLDS[id], 0, 0)),
				WORLDS[id].road,
				...['sky', 'ink', 'glow', 'ground-1', 'ground-2', 'ground-3'].map((role) => tone(id, role))
			]),
			// Library page scenes (workouts/ui/library/scenes.ts) use the wall palette.
			'wall-sky',
			'wall-glow',
			'wall-ink',
			'wall-ground-1',
			'wall-ground-2',
			'wall-ground-3',
			'wall-road',
			'wall-flag',
			'wall-snow-far',
			'wall-shade',
			// Library scenes also use century, trail and fondo tokens.
			'century-sun',
			'century-cloud',
			'century-field-1',
			'century-field-2',
			'century-road',
			'trail-far-1',
			'trail-wood-1',
			'trail-wood-2',
			'trail-road',
			'fondo-sun',
			'fondo-hill-1',
			'fondo-hill-2',
			'fondo-road',
			'fondo-flag'
		]);
		// The Time machine's places are checked by its own places.test.ts.
		const places = /^(ventoux|alpe|galibier|huy|flat|five|ten|halfway|city)-/;
		expect([...tokens].filter((name) => !used.has(name) && !places.test(name))).toEqual([]);
	});
});
