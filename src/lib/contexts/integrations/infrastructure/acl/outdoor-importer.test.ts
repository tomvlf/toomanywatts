// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { outdoorActivityImporter } from './outdoor-importer';

/** A scripted Outdoor import run that records its sources and whether it was closed. */
function session() {
	const run = {
		import: vi.fn(async () =>
			ok({
				imported: 0,
				duplicates: 1,
				skipped: 1,
				failed: 0,
				reasons: [{ filename: 'a.fit', reason: 'Already stored.' }]
			})
		),
		close: vi.fn()
	};
	return run;
}

it('hands one named file to the local import and keeps its counts and reasons', async () => {
	const run = session();
	const bytes = new Uint8Array([1]);
	expect(await outdoorActivityImporter(async () => ok(run)).importFile('a.fit', bytes)).toEqual(
		ok({ imported: 0, duplicates: 1, skipped: 1, failed: 0, reasons: ['Already stored.'] })
	);
	expect(run.import).toHaveBeenCalledWith({ file: { name: 'a.fit', bytes } });
	await outdoorActivityImporter(async () => ok(run)).importFile('b.fit', bytes, {
		title: 'Zone 2',
		kind: 'indoor'
	});
	expect(run.import).toHaveBeenLastCalledWith({
		file: { name: 'b.fit', bytes, title: 'Zone 2', kind: 'indoor' }
	});
	expect(await outdoorActivityImporter(async () => err('busy')).importFile('a', bytes)).toEqual(
		err('busy')
	);
});

it('imports every file until finish as one local run, closed once', async () => {
	const first = session();
	const second = session();
	const open = vi.fn().mockResolvedValueOnce(ok(first)).mockResolvedValueOnce(ok(second));
	const importer = outdoorActivityImporter(open);
	const bytes = new Uint8Array([1]);
	await importer.importFile('a.fit', bytes);
	await importer.importFile('b.fit', bytes);
	expect(open).toHaveBeenCalledTimes(1);
	expect(first.import).toHaveBeenCalledTimes(2);
	expect(first.close).not.toHaveBeenCalled();
	await importer.finish();
	await importer.finish();
	expect(first.close).toHaveBeenCalledTimes(1);
	// The next history import is a run of its own.
	await importer.importFile('c.fit', bytes);
	await importer.finish();
	expect(open).toHaveBeenCalledTimes(2);
	expect(second.close).toHaveBeenCalledTimes(1);
});

it('finishes without a run when no file was imported', async () => {
	const open = vi.fn();
	await outdoorActivityImporter(open).finish();
	expect(open).not.toHaveBeenCalled();
});

it('passes a failed local import through as it is', async () => {
	const run = { import: vi.fn(async () => err('corrupt fit')), close: vi.fn() };
	const bytes = new Uint8Array([1]);
	expect(await outdoorActivityImporter(async () => ok(run)).importFile('a.fit', bytes)).toEqual(
		err('corrupt fit')
	);
});
