// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err } from '$lib/shared-kernel/types';
import { memoryChoiceStore } from '../../domain/memory';
import { readKeepScreenOn } from '../queries/keep-screen-on';
import { ChooseKeepScreenOn } from './ChooseKeepScreenOn';

it('keeps the screen choice off until chosen, then remembers it', () => {
	const store = memoryChoiceStore();
	expect(readKeepScreenOn(store)()).toEqual({ ok: true, value: false });
	expect(ChooseKeepScreenOn(store)(true)).toEqual({ ok: true, value: undefined });
	expect(readKeepScreenOn(store)()).toEqual({ ok: true, value: true });
	ChooseKeepScreenOn(store)(false);
	expect(readKeepScreenOn(store)()).toEqual({ ok: true, value: false });
});

it('reports a storage failure instead of guessing', () => {
	const store = { read: () => err('blocked'), write: () => err('blocked') };
	expect(readKeepScreenOn(store)()).toEqual(err('blocked'));
	expect(ChooseKeepScreenOn(store)(true)).toEqual(err('blocked'));
});
