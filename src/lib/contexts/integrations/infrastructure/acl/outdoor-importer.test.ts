// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { outdoorActivityImporter } from './outdoor-importer';

it('hands one named file to the local import and keeps its counts and reasons', async () => {
	const importActivities = vi.fn(async () =>
		ok({
			imported: 0,
			duplicates: 1,
			skipped: 1,
			failed: 0,
			reasons: [{ filename: 'a.fit', reason: 'Already stored.' }]
		})
	);
	const bytes = new Uint8Array([1]);
	expect(await outdoorActivityImporter(importActivities).importFile('a.fit', bytes)).toEqual(
		ok({ imported: 0, duplicates: 1, skipped: 1, failed: 0, reasons: ['Already stored.'] })
	);
	expect(importActivities).toHaveBeenCalledWith({ file: { name: 'a.fit', bytes } });
	expect(await outdoorActivityImporter(async () => err('busy')).importFile('a', bytes)).toEqual(
		err('busy')
	);
});
