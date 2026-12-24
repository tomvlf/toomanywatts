// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { hours, shortHours } from './duration';

it('says minutes in hours, without a stray 60', () => {
	expect([45, 60, 418, 240, 59.6, 119.5].map(hours)).toEqual([
		'45 min',
		'1 h',
		'6 h 58',
		'4 h',
		'1 h',
		'2 h'
	]);
	expect([45, 198.5, 240].map(shortHours)).toEqual(['45', '3:19', '4:00']);
	expect([hours(null), shortHours(null)]).toEqual(['--', '--']);
});
