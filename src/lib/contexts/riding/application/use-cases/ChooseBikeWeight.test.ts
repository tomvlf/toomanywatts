// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err } from '$lib/shared-kernel/types';
import { memoryBikeWeightStore } from '../../domain/memory';
import { readBikeWeight } from '../queries/bike-weight';
import { ChooseBikeWeight } from './ChooseBikeWeight';

it('reads the stated 9 kg bike until one is chosen, then remembers it', () => {
	const store = memoryBikeWeightStore();
	expect(readBikeWeight(store)()).toEqual({ ok: true, value: 9 });
	expect(ChooseBikeWeight(store)(7.84)).toEqual({ ok: true, value: 7.8 });
	expect(store.saved).toBe(7.8);
	expect(readBikeWeight(store)()).toEqual({ ok: true, value: 7.8 });
});

it('refuses a weight outside 3 to 30 kg and keeps the old one', () => {
	const store = memoryBikeWeightStore(8);
	expect(ChooseBikeWeight(store)(45)).toEqual(err('Enter a bike weight from 3 to 30 kg.'));
	expect(store.saved).toBe(8);
});

it('falls back to 9 kg for a stored value outside the range', () => {
	expect(readBikeWeight(memoryBikeWeightStore(200))()).toEqual({ ok: true, value: 9 });
});

it('reports a storage failure instead of guessing', () => {
	const store = { read: () => err('blocked'), write: () => err('blocked') };
	expect(readBikeWeight(store)()).toEqual(err('blocked'));
	expect(ChooseBikeWeight(store)(9)).toEqual(err('blocked'));
});
