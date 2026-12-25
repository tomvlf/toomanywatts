// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { bytes } from './bytes';

it.each([
	[0, '0 B'],
	[999, '999 B'],
	[1500, '1.5 kB'],
	[2_340_000, '2.3 MB'],
	[5e15, '5,000 TB']
])('shows %i bytes in the unit that fits', (value, shown) => expect(bytes(value)).toBe(shown));

it('shows an unknown size as unknown, not as zero', () => expect(bytes(null)).toBe('--'));
