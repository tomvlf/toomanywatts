// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { flattenSwf, parseSwf, percentOf, SWF_LIMITS } from './swf';

const valid = {
	version: '0.4.0',
	title: '3x10 threshold',
	sport: 'cycling',
	content: [
		{
			type: 'section',
			phase: 'warmup',
			content: [
				{
					type: 'step',
					volume: { type: 'constant', quantity: 'duration', value: 600 },
					intensity: {
						type: 'ramp',
						quantity: 'power',
						start: { percent: 50, of: 'ftp' },
						end: { percent: 75, of: 'ftp' }
					}
				}
			]
		},
		{
			type: 'repeat',
			count: 3,
			content: [
				{
					type: 'step',
					volume: { type: 'constant', quantity: 'duration', value: 600 },
					intensity: { type: 'constant', quantity: 'power', value: { percent: 98, of: 'ftp' } }
				},
				{
					type: 'step',
					effort: 'rest',
					volume: { type: 'constant', quantity: 'duration', value: 300 }
				}
			]
		}
	]
};

describe('SWF schema', () => {
	it('accepts the pinned subset and expands sections and repeats in order', () => {
		const parsed = parseSwf(valid);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		const flat = flattenSwf(parsed.value);
		expect(flat.ok && flat.value.map((step) => [step.phase, step.effort, step.seconds])).toEqual([
			['warmup', 'work', 600],
			['main', 'work', 600],
			['main', 'rest', 300],
			['main', 'work', 600],
			['main', 'rest', 300],
			['main', 'work', 600],
			['main', 'rest', 300]
		]);
	});

	it('keeps an unknown rest intensity null instead of inventing zero', () => {
		const flat = parseSwf(valid);
		const steps = flat.ok ? flattenSwf(flat.value) : flat;
		expect(steps.ok && steps.value[2].intensity).toBeNull();
		expect(steps.ok && steps.value[2].metres).toBeNull();
	});

	it('reads a rowing workout', () => {
		expect(parseSwf({ ...valid, sport: 'rowing' })).toMatchObject({
			ok: true,
			value: { sport: 'rowing' }
		});
	});

	it.each([
		['unknown fields', { ...valid, extra: true }],
		['an unknown sport', { ...valid, sport: 'skating' }],
		['an empty workout', { ...valid, content: [] }],
		[
			'a non-positive duration',
			{
				...valid,
				content: [{ type: 'step', volume: { type: 'constant', quantity: 'duration', value: 0 } }]
			}
		],
		['an empty step', { ...valid, content: [{ type: 'step' }] }],
		[
			'a repeat count above the cap',
			{
				...valid,
				content: [{ ...valid.content[1], count: SWF_LIMITS.repeat + 1 }]
			}
		],
		['non-object input', 'not a workout']
	])('rejects %s with err', (_label, input) => {
		expect(parseSwf(input).ok).toBe(false);
	});

	it('rejects expansions above the step cap', () => {
		const step = {
			type: 'step',
			volume: { type: 'constant', quantity: 'duration', value: 1 }
		};
		const nested = {
			...valid,
			content: [
				{ type: 'repeat', count: 100, content: [{ type: 'repeat', count: 100, content: [step] }] }
			]
		};
		const result = parseSwf(nested);
		expect(result.ok).toBe(false);
		expect(!result.ok && result.error).toMatch(/too many steps/);
	});

	it('reads relative targets and refuses to guess absolute ones', () => {
		expect(percentOf({ percent: 88, of: 'ftp' })).toBe(88);
		expect(percentOf(250)).toBeNull();
	});
});
