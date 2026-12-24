// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { bytes } from './bytes';

const digits = (value: number) =>
	new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(value);

it.each([
	[0, 0, 'B'],
	[999, 999, 'B'],
	[1500, 1.5, 'kB'],
	[2_340_000, 2.3, 'MB'],
	[5e15, 5000, 'TB']
])('shows %i bytes in the unit that fits', (value, shown, unit) =>
	expect(bytes(value)).toBe(`${digits(shown)} ${unit}`)
);

it('shows an unknown size as unknown, not as zero', () => expect(bytes(null)).toBe('--'));
