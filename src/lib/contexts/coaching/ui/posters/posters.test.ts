// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GOAL_TEMPLATES } from '../../domain/services/goal-templates';
import { GOALS } from '$lib/ui/art/goals.js';
import { drawPoster, landOf, loadLand } from './land';
import { POSTERS, planArt, posterFor, posterGoals, tone, type PosterId } from './poster';

const css = readFileSync('src/routes/base.css', 'utf8');
const ids = Object.keys(POSTERS) as PosterId[];

describe('posterGoals', () => {
	it('puts your own route first, then a poster for every approved template, and no event last', () => {
		const goals = posterGoals(GOAL_TEMPLATES);
		expect(goals.map((goal) => goal.id)).toEqual(ids);
		expect(goals[0]).toMatchObject({ name: 'Your route', size: 'GPX', template: null });
		expect(goals.at(-1)).toMatchObject({ name: 'Get fitter', template: null });
		for (const template of GOAL_TEMPLATES) expect(posterFor(goals, template.id)).toBeDefined();
		expect(posterFor(goals, 'swim-1500')).toMatchObject({
			name: '1,500\u00a0m swim',
			size: 'In the pool',
			art: 'swim-1500'
		});
		expect(posterFor(goals, 'open-water-3')).toMatchObject({ name: '3 km swim' });
		expect(posterFor(goals, 'open-water-5')).toMatchObject({ name: '5 km swim' });
		expect(
			['row-2000', 'head-race', 'row-half'].map((id) => {
				const { name, size } = posterFor(goals, id)!;
				return [name, size];
			})
		).toEqual([
			['2,000\u00a0m row', 'Race'],
			['Head race', '6 km river'],
			['Row half marathon', '21 km']
		]);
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
		expect(goals).toHaveLength(posterGoals(GOAL_TEMPLATES).length + 1);
		expect(goals.at(-2)).toMatchObject({ id: 'triathlon', name: 'Triathlon', size: '' });
		// A faster aim whose event is gone stands on its own rather than disappearing.
		expect(posterGoals([GOAL_TEMPLATES[1]!])[1]!.template?.id).toBe('gran-fondo-perform');
	});
});

it('gives a saved plan the art of its goal, and one without a known goal the art of its kind', () => {
	const art = (plan: Parameters<typeof planArt>[1]) => planArt(GOAL_TEMPLATES, plan);
	expect(art({ goalTemplateId: 'marathon', planningMode: 'goal-directed' })).toBe('marathon');
	expect(art({ goalTemplateId: 'open-water-3', planningMode: 'goal-directed' })).toBe(
		'open-water-3'
	);
	expect(art({ goalTemplateId: 'gpx-route', planningMode: 'goal-directed' })).toBe('gpx-route');
	expect(art({ goalTemplateId: 'gone', planningMode: 'goal-directed' })).toBe('gran-fondo');
	expect(art({ planningMode: 'legacy' })).toBe('fitness');
	expect(art({})).toBe('fitness');
});

it('loads water posters and land only for the goals that have them', async () => {
	expect(await loadLand('gran-fondo')).toBe(GOALS.fondo);
	expect(landOf('gran-fondo')).toBe(GOALS.fondo);
	// Not the mountains of another goal while the lake is on its way.
	expect(landOf('open-water-3')).toBeNull();
	const look = await loadLand('open-water-3');
	expect(landOf('open-water-3')).toBe(look);
	expect(look).toMatchObject({ sport: 'swim', water: { wide: 2.3, floats: true } });
	expect(look.season).toBeTypeOf('function');
	expect(await drawPoster('swim-1500', 174, 140)).toContain('<');
	for (const id of ['row-2000', 'head-race', 'row-half'] as const) {
		expect(await loadLand(id)).toMatchObject({ sport: 'row' });
		expect(await drawPoster(id, 174, 140)).toContain('<');
	}
	expect(await drawPoster('gran-fondo', 174, 140)).toContain('<');
});

describe('poster colors', () => {
	it('names only tokens that base.css defines', () => {
		// The colors live code asks for: tone() over the roles the pages paint
		// (CoachRoad, PosterTile, PosterScene, PlanSetup), and paper and ink.
		for (const id of ids)
			for (const role of ['sky', 'ink', 'ground-1', 'ground-2', 'ground-3']) {
				const name = tone(id, role);
				expect(css, `--poster-${name}`).toContain(`--poster-${name}:`);
			}
		expect(css).toContain('--poster-paper:');
		expect(css).toContain('--poster-ink:');
	});
});
