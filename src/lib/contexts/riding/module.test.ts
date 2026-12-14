// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { chooseCountdownBeep, countdownBeep } from './module';

afterEach(() => vi.unstubAllGlobals());

it('remembers the countdown beep in local storage', () => {
	const items = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value)
	});
	expect(countdownBeep()()).toEqual({ ok: true, value: false });
	expect(chooseCountdownBeep()(true)).toEqual({ ok: true, value: undefined });
	expect(countdownBeep()()).toEqual({ ok: true, value: true });
});

it('reports unavailable storage', () => {
	vi.stubGlobal('localStorage', undefined);
	expect(countdownBeep()().ok).toBe(false);
});
