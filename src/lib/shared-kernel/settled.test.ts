// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { attempt, ok, settled } from './types';

it('gives work that throws as an answer in words', async () => {
	const broken = () => Promise.reject(new Error('closed'));
	expect(await settled(broken)).toEqual({ ok: false, error: 'closed' });
	expect(await settled(async () => ok(1))).toEqual(ok(1));
	expect(await attempt('Cannot read', broken)).toEqual({ ok: false, error: 'Cannot read: closed' });
	expect(await attempt('Cannot read', async () => ok(1))).toEqual(ok(1));
});
