// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { gzipSync } from 'node:zlib';
import { ok } from '$lib/shared-kernel/types';
import { MAX_FIT_BYTES, inflate } from './fit-bytes';

const plain = new Uint8Array([14, 16, 1, 2, 3]);

it('passes plain FIT bytes through and unpacks gzipped ones', async () => {
	expect(await inflate(plain)).toEqual(ok(plain));
	const packed = new Uint8Array(gzipSync(plain));
	expect(await inflate(packed)).toEqual(ok(plain));
});

it('refuses empty, damaged or oversized files', async () => {
	expect((await inflate(new Uint8Array())).ok).toBe(false);
	expect((await inflate(new Uint8Array([0x1f, 0x8b, 8, 0, 9, 9]))).ok).toBe(false);
	expect((await inflate(new Uint8Array(MAX_FIT_BYTES + 1))).ok).toBe(false);
	const bomb = new Uint8Array(gzipSync(new Uint8Array(MAX_FIT_BYTES + 1)));
	expect(await inflate(bomb)).toEqual({
		ok: false,
		error: 'The activity file is too large to import.'
	});
});
