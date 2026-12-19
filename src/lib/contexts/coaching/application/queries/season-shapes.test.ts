// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { seasonShapes } from './season-shapes';

it('offers every template with stages that fill the pre-taper calendar', () => {
	const shapes = seasonShapes();
	expect(shapes.map((shape) => shape.id)).toEqual([
		'linear',
		'block',
		'reverse-linear',
		'polarized',
		'pyramidal'
	]);
	for (const shape of shapes)
		expect(shape.stages.reduce((sum, stage) => sum + stage.share, 0)).toBeCloseTo(1);
});

it('names the phase each stage becomes in the plan', () => {
	const linear = seasonShapes().find((shape) => shape.id === 'linear')!;
	expect(linear.stages.map((stage) => [stage.focus, stage.phase])).toEqual([
		['base', 'base'],
		['threshold', 'build'],
		['race', 'peak']
	]);
	const reverse = seasonShapes().find((shape) => shape.id === 'reverse-linear')!;
	expect(reverse.stages.map((stage) => stage.phase)).toEqual(['build', 'base', 'peak']);
});
