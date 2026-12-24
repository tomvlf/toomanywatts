// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { combinedSource } from './load-source';

it('names every sport and load method the all-sports load added up', () => {
	const label = (id: string) => id[0]!.toUpperCase() + id.slice(1);
	expect(combinedSource(['ride'], ['powerTSS'], label)).toBe('Ride load (powerTSS)');
	expect(combinedSource(['ride', 'run'], ['hrTSS', 'powerTSS', 'rTSS'], label)).toBe(
		'Ride and Run load (hrTSS, powerTSS and rTSS)'
	);
});
