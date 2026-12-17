// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { parseAthlete, parseUploadReceipt } from './intervals-json';

it('reads the athlete and treats a blank name as missing', () => {
	expect(parseAthlete({ id: 'i42', name: ' Tom ' })).toEqual(ok({ id: 'i42', name: 'Tom' }));
	expect(parseAthlete({ id: 42, name: '' })).toEqual(ok({ id: '42', name: null }));
	expect(parseAthlete({ name: 'x' }).ok).toBe(false);
	expect(parseAthlete([]).ok).toBe(false);
	expect(parseAthlete({ id: 1.5 }).ok).toBe(false);
});

it('reads the created activity ID and whether it was new', () => {
	expect(parseUploadReceipt(201, { id: 'u', activities: [{ id: 'a7' }] })).toEqual(
		ok({ remoteId: 'a7', created: true })
	);
	expect(parseUploadReceipt(200, { id: 'u1' })).toEqual(ok({ remoteId: 'u1', created: false }));
	expect(parseUploadReceipt(200, { activities: [] })).toEqual(
		ok({ remoteId: null, created: false })
	);
	expect(parseUploadReceipt(201, null).ok).toBe(false);
});
