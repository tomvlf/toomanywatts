// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { readCredits } from './credits';

describe('readCredits', () => {
	it('gives the app license, the data credits and the bundled libraries', () => {
		const credits = readCredits();
		expect(credits.app).toEqual({
			name: 'Too Many Watts',
			license: 'Apache-2.0',
			url: 'https://github.com/tomvlf/toomanywatts'
		});
		expect(credits.data.map((entry) => entry.name)).toContain('OpenStreetMap');
		expect(credits.libraries.length).toBeGreaterThan(0);
	});
});
