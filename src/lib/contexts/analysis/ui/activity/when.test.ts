// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { formatDay, formatWhen } from './when';

const at = Date.UTC(2026, 11, 15, 17, 4);

it('shows the weekday, date and start time in the given locale and zone', () => {
	expect(formatWhen(at, 'en-GB', 'Europe/Brussels')).toBe('Tue, 15 Dec 2026, 18:04');
	expect(formatDay(at, 'en-GB', 'UTC')).toBe('15 Dec 2026');
});
