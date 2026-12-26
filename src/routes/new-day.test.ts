// SPDX-License-Identifier: Apache-2.0
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { onNewDay } from './new-day';

afterEach(() => vi.useRealTimers());

it('reads again once when the page returns on another day', () => {
	vi.useFakeTimers({ now: new Date(2026, 11, 25, 12) });
	const read = vi.fn();
	const back = () => document.dispatchEvent(new Event('visibilitychange'));
	const stop = onNewDay(read);
	back();
	expect(read).not.toHaveBeenCalled();
	vi.setSystemTime(new Date(2026, 11, 26, 12));
	back();
	back();
	expect(read).toHaveBeenCalledTimes(1);
	stop();
	vi.setSystemTime(new Date(2026, 11, 27, 12));
	back();
	expect(read).toHaveBeenCalledTimes(1);
});
