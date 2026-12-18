// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { resampleProfile } from './elevation-profile';

it('keeps a steady grade exactly steady, ends included', () => {
	const result = resampleProfile(
		[
			{ d: 0, alt: 100 },
			{ d: 1000, alt: 160 }
		],
		1000
	);
	if (!result.ok) throw new Error(result.error);
	expect(result.value).toHaveLength(101);
	expect(result.value.every((p) => p.grade === 6)).toBe(true);
	expect(result.value[50]).toEqual({ d: 500, alt: 130, grade: 6 });
});

it('holds the altitude before the first and after the last measurement', () => {
	const result = resampleProfile(
		[
			{ d: 100, alt: 10 },
			{ d: 200, alt: 20 }
		],
		300
	);
	if (!result.ok) throw new Error(result.error);
	expect(result.value[0]!.alt).toBe(10);
	expect(result.value.at(-1)!.alt).toBe(20);
	expect(result.value.at(-1)!.grade).toBe(0);
});

it('refuses fewer than two measurements, non-finite values and a path under one step', () => {
	expect(resampleProfile([{ d: 0, alt: 1 }], 500).ok).toBe(false);
	expect(
		resampleProfile(
			[
				{ d: 0, alt: 1 },
				{ d: 5, alt: Number.NaN }
			],
			500
		).ok
	).toBe(false);
	expect(
		resampleProfile(
			[
				{ d: 0, alt: 1 },
				{ d: 5, alt: 2 }
			],
			5
		).ok
	).toBe(false);
});
