// SPDX-License-Identifier: Apache-2.0
import { createHash, randomBytes } from 'node:crypto';
import { expect, it } from 'vitest';
import { Sha256 } from './sha256';

const reference = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

it('matches the platform digest at every length around the block and padding edges', () => {
	for (let length = 0; length <= 200; length++) {
		const bytes = randomBytes(length);
		expect(new Sha256().update(bytes).hex()).toBe(reference(bytes));
	}
});

it('gives the same digest however the bytes are cut', () => {
	const bytes = randomBytes(10_000);
	for (const size of [1, 7, 63, 64, 65, 1000, 9999]) {
		const hash = new Sha256();
		for (let at = 0; at < bytes.length; at += size) hash.update(bytes.subarray(at, at + size));
		expect(hash.hex()).toBe(reference(bytes));
	}
});
