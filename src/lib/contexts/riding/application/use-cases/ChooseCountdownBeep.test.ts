// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err } from '$lib/shared-kernel/types';
import { memoryChoiceStore } from '../../domain/memory';
import { readCountdownBeep } from '../queries/countdown-beep';
import { ChooseCountdownBeep } from './ChooseCountdownBeep';

it('keeps beeps off until chosen, then remembers the choice', () => {
	const store = memoryChoiceStore();
	expect(readCountdownBeep(store)()).toEqual({ ok: true, value: false });
	expect(ChooseCountdownBeep(store)(true)).toEqual({ ok: true, value: undefined });
	expect(store.saved).toBe(true);
	expect(readCountdownBeep(store)()).toEqual({ ok: true, value: true });
	ChooseCountdownBeep(store)(false);
	expect(readCountdownBeep(store)()).toEqual({ ok: true, value: false });
});

it('reports a storage failure instead of guessing', () => {
	const store = { read: () => err('blocked'), write: () => err('blocked') };
	expect(readCountdownBeep(store)()).toEqual(err('blocked'));
	expect(ChooseCountdownBeep(store)(true)).toEqual(err('blocked'));
});
