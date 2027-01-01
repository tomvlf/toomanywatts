// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import {
	type ActivityImporter,
	type ConnectionStore,
	type ImportStateStore,
	type LocalActivities,
	type ItemResult
} from '../../domain/ports';
import {
	memoryActivityImporter,
	memoryConnectionStore,
	memoryImportState,
	memoryLocalActivities,
	scriptedIntervalsGateway
} from '../../domain/memory';
import type { BulkFitFile, ImportState, RemoteActivity } from '../../domain/history';
import { addDays, IMPORT_RULES } from '../../domain/history';
import { ImportHistory, type ImportProgress } from './ImportHistory';

const connection = {
	athleteId: 'i1',
	athleteName: null,
	connectedAt: 0,
	keyHint: 'k',
	credential: { kind: 'apiKey', key: 'k' } as const
};
/** Noon on 17 Dec 2026, local time: the import's today. */
const now = new Date(2026, 11, 17, 12).getTime();
const ride = (id: string, day: string, extra: Partial<RemoteActivity> = {}): RemoteActivity => ({
	id,
	startLocal: `${day}T08:00:00`,
	type: 'Ride',
	name: `Ride ${id}`,
	externalId: null,
	source: 'UPLOAD',
	fileType: 'fit',
	...extra
});
const file = ok(new Uint8Array([1]));

function setup(
	options: {
		activities?: Result<readonly RemoteActivity[]>;
		files?: Record<string, ItemResult<Uint8Array<ArrayBuffer>>>;
		fitFiles?: ItemResult<readonly BulkFitFile[]>;
		state?: ImportStateStore;
		store?: ConnectionStore;
		importer?: ActivityImporter;
		local?: LocalActivities;
		riding?: () => boolean;
	} = {}
) {
	const { gateway, calls } = scriptedIntervalsGateway({
		activities: options.activities,
		files: options.files,
		fitFiles: options.fitFiles
	});
	const state = options.state ?? memoryImportState();
	const fake = memoryActivityImporter();
	const bus = new EventBus();
	const events: unknown[] = [];
	bus.on('IntervalsHistoryImported', (data) => events.push(data));
	const run = ImportHistory({
		gateway,
		store: options.store ?? memoryConnectionStore(connection),
		state,
		importer: options.importer ?? fake.importer,
		local: options.local ?? memoryLocalActivities(),
		bus,
		clock: { now: () => now },
		riding: options.riding ?? (() => false)
	});
	return { run, calls, state, names: fake.names, runs: fake.runs, events };
}

describe('ImportHistory', () => {
	it('walks 90-day windows oldest first and stores each file once', async () => {
		const { run, calls, state, names, events } = setup({
			activities: ok([ride('b', '2026-12-03'), ride('a', '2026-11-20'), ride('c', '2026-12-16')]),
			files: { a: file, b: file, c: file }
		});
		const progress: ImportProgress[] = [];
		const result = await run({ from: '2026-11-01', onProgress: (row) => progress.push(row) });
		// From 1 Nov the 90-day window already reaches today (17 Dec), so one list call.
		expect(calls.activities).toEqual([['2026-11-01', '2026-12-17']]);
		expect(names).toEqual(['intervals-a.fit', 'intervals-b.fit', 'intervals-c.fit']);
		expect(result).toEqual(
			ok({
				imported: 3,
				duplicates: 0,
				skipped: 0,
				failed: 0,
				reasons: [],
				through: '2026-12-17',
				complete: true,
				stopped: null
			})
		);
		expect(state.read()).toEqual(
			ok({
				athleteId: 'i1',
				from: '2026-11-01',
				next: '2026-12-18',
				// What is settled and here needs no note; the last week is listed again.
				seen: ['c'],
				rules: IMPORT_RULES,
				initial: false
			})
		);
		expect(progress.at(-1)).toEqual({
			oldest: '2026-11-01',
			newest: '2026-12-17',
			done: 3,
			total: 3,
			imported: 3
		});
		expect(events).toEqual([{ imported: 3, through: '2026-12-17', complete: true }]);
	});

	it('halves a window whose list reply looks truncated by a server row cap', async () => {
		// 60 rides inside the first 90-day window: 30 in its first half, 30 in its second.
		const first = Array.from({ length: 30 }, (_, i) => ride(`a${i}`, addDays('2026-09-01', i)));
		const second = Array.from({ length: 30 }, (_, i) => ride(`b${i}`, addDays('2026-10-16', i)));
		const files = Object.fromEntries([...first, ...second].map((row) => [row.id, file]));
		const { run, calls, state } = setup({
			activities: ok([...first, ...second]),
			files
		});
		const result = await run({ from: '2026-09-01' });
		expect(result.ok).toBe(true);
		// The first 90-day reply (60 rows) looked truncated, so the run halved the window to
		// 45 days and re-listed; each half then fit under the truncation threshold.
		expect(calls.activities).toEqual([
			['2026-09-01', '2026-11-29'],
			['2026-09-01', '2026-10-15'],
			['2026-10-16', '2026-11-29'],
			['2026-11-30', '2026-12-17']
		]);
		expect(calls.fitFile).toHaveLength(60);
		expect(state.read()).toMatchObject(ok({ next: '2026-12-18', initial: false }));
	});

	it('fetches several pending files in one bulk request', async () => {
		const { run, calls, names } = setup({
			activities: ok([ride('a', '2026-12-01'), ride('b', '2026-12-02'), ride('c', '2026-12-03')]),
			fitFiles: ok([
				{ id: 'a', bytes: new Uint8Array([1]) },
				{ id: 'b', bytes: new Uint8Array([2]) },
				{ id: 'c', bytes: new Uint8Array([3]) }
			])
		});
		const result = await run({ from: '2026-12-01' });
		expect(result.ok).toBe(true);
		expect(calls.fitFiles).toEqual([['a', 'b', 'c']]);
		expect(calls.fitFile).toEqual([]);
		expect(names).toEqual(['intervals-a.fit', 'intervals-b.fit', 'intervals-c.fit']);
	});

	it('asks a bulk archive only for what the app can use', async () => {
		const { run, calls } = setup({
			activities: ok([
				ride('a', '2026-12-01'),
				ride('walk', '2026-12-02', { type: 'Walk' }),
				ride('b', '2026-12-03')
			]),
			fitFiles: ok(['a', 'b'].map((id) => ({ id, bytes: new Uint8Array([1]) })))
		});
		expect(await run({ from: '2026-12-01' })).toMatchObject(ok({ imported: 2, skipped: 1 }));
		expect(calls.fitFiles).toEqual([['a', 'b']]);
	});

	it('fetches one at a time what the bulk archive did not carry', async () => {
		const { run, calls, names } = setup({
			activities: ok([ride('a', '2026-12-01'), ride('b', '2026-12-02'), ride('c', '2026-12-03')]),
			files: { c: file },
			// The archive carries a and b only, like Strava-sourced activities being left out.
			fitFiles: ok([
				{ id: 'a', bytes: new Uint8Array([1]) },
				{ id: 'b', bytes: new Uint8Array([2]) }
			])
		});
		const result = await run({ from: '2026-12-01' });
		expect(result.ok).toBe(true);
		expect(calls.fitFiles).toEqual([['a', 'b', 'c']]);
		expect(calls.fitFile).toEqual(['c']);
		expect(names).toEqual(['intervals-a.fit', 'intervals-b.fit', 'intervals-c.fit']);
	});

	it('falls back to one file at a time when bulk fails, and does not retry it', async () => {
		const { run, calls, names } = setup({
			activities: ok([
				ride('a1', '2026-09-01'),
				ride('a2', '2026-09-02'),
				ride('b1', '2026-11-01'),
				ride('b2', '2026-11-02')
			]),
			files: { a1: file, a2: file, b1: file, b2: file },
			fitFiles: err('no bulk today')
		});
		const result = await run({ from: '2026-08-01' });
		expect(result.ok).toBe(true);
		// Two windows with two pending files each: one bulk attempt in the first, then the
		// failure holds for the rest of the run and every file comes one at a time.
		expect(calls.fitFiles).toEqual([['a1', 'a2']]);
		expect(calls.fitFile).toEqual(['a1', 'a2', 'b1', 'b2']);
		expect(names).toEqual([
			'intervals-a1.fit',
			'intervals-a2.fit',
			'intervals-b1.fit',
			'intervals-b2.fit'
		]);
	});

	it('fetches a single pending file one at a time, without a bulk request', async () => {
		const { run, calls } = setup({
			activities: ok([ride('a', '2026-12-01')]),
			files: { a: file },
			fitFiles: ok([{ id: 'a', bytes: new Uint8Array([1]) }])
		});
		expect((await run({ from: '2026-12-01' })).ok).toBe(true);
		expect(calls.fitFiles).toEqual([]);
		expect(calls.fitFile).toEqual(['a']);
	});

	it('hands each activity name and kind to the local import', async () => {
		const importFile = vi.fn<ActivityImporter['importFile']>(async () =>
			ok({ imported: 1, duplicates: 0, skipped: 0, failed: 0, reasons: [] })
		);
		const { run } = setup({
			activities: ok([
				ride('n', '2026-12-11'),
				ride('u', '2026-12-12', { name: null, type: 'GravelRide' })
			]),
			files: { n: file, u: file },
			importer: { finish: async () => {}, importFile }
		});
		await run({ from: '2026-12-11' });
		expect(importFile.mock.calls.map(([name, , details]) => [name, details])).toEqual([
			['intervals-n.fit', { title: 'Ride n', kind: undefined }],
			['intervals-u.fit', { title: undefined, kind: 'gravel' }]
		]);
	});

	it('lists what it skipped and what the local import refused, with names and days', async () => {
		const importer: ActivityImporter = {
			finish: async () => {},
			importFile: async () =>
				ok({ imported: 0, duplicates: 1, skipped: 0, failed: 0, reasons: ['Already stored.'] })
		};
		const { run } = setup({
			activities: ok([
				ride('own', '2026-12-10', { externalId: 'toomanywatts:x' }),
				ride('d', '2026-12-11')
			]),
			files: { d: file },
			importer,
			local: memoryLocalActivities([{ id: 'x', startedAt: null, sport: 'ride', named: true }])
		});
		const result = await run({ from: '2026-12-10' });
		expect(result).toMatchObject({
			ok: true,
			value: {
				imported: 0,
				duplicates: 1,
				skipped: 1,
				reasons: [
					'Ride own (2026-12-10): Recorded in this app and uploaded from it.',
					'Ride d (2026-12-11): Already stored.'
				]
			}
		});
	});

	it('stops at a failed download and resumes there without fetching anything twice', async () => {
		const activities = ok([ride('a', '2026-12-01'), ride('b', '2026-12-02')]);
		const state = memoryImportState();
		const first = setup({ activities, files: { a: file }, state });
		const stopped = await first.run({ from: '2026-12-01' });
		expect(stopped).toMatchObject({
			ok: true,
			value: {
				imported: 1,
				complete: false,
				through: null,
				stopped: { why: 'failure', message: 'No file for b.' }
			}
		});
		const second = setup({ activities, files: { a: file, b: file }, state });
		const resumed = await second.run({ from: '2026-12-01' });
		expect(second.calls.fitFile).toEqual(['b']);
		expect(resumed).toMatchObject({ ok: true, value: { imported: 1, complete: true } });
	});

	it('passes over an activity whose file Intervals.icu cannot deliver', async () => {
		const { run, state } = setup({
			activities: ok([ride('gone', '2026-12-01'), ride('b', '2026-12-02')]),
			files: { gone: { ok: false, error: 'Unknown activity.', scope: 'activity' }, b: file }
		});
		expect(await run({ from: '2026-12-01' })).toMatchObject({
			ok: true,
			value: {
				imported: 1,
				failed: 1,
				complete: true,
				reasons: ['Ride gone (2026-12-01): Unknown activity.']
			}
		});
		expect(state.read()).toMatchObject(ok({ seen: ['gone'] }));
	});

	it('stops at a server error, and passes the activity over when it fails again', async () => {
		const activities = ok([ride('a', '2026-12-01'), ride('b', '2026-12-02')]);
		const files = { a: { ok: false, error: 'HTTP 500', scope: 'server' } as const, b: file };
		const state = memoryImportState();
		expect(await setup({ activities, files, state }).run({ from: '2026-12-01' })).toMatchObject(
			ok({ imported: 0, stopped: { why: 'failure', message: 'HTTP 500' } })
		);
		expect(await setup({ activities, files, state }).run({ from: '2026-12-01' })).toMatchObject(
			ok({ imported: 1, failed: 1, complete: true })
		);
	});

	it('tries an activity again that could not be stored', async () => {
		const activities = ok([ride('a', '2026-12-01')]);
		const state = memoryImportState();
		const full: ActivityImporter = {
			finish: async () => {},
			importFile: async () =>
				ok({
					imported: 0,
					duplicates: 0,
					skipped: 0,
					failed: 1,
					unsaved: 1,
					reasons: ['Storage is full.']
				})
		};
		expect(
			await setup({ activities, files: { a: file }, state, importer: full }).run({
				from: '2026-12-01'
			})
		).toMatchObject(ok({ stopped: { why: 'failure', message: 'Storage is full.' } }));
		expect(
			await setup({ activities, files: { a: file }, state }).run({ from: '2026-12-01' })
		).toMatchObject(ok({ imported: 1, complete: true }));
	});

	it('after finishing, rechecks the last week only', async () => {
		const state = memoryImportState({
			athleteId: 'i1',
			from: '2026-01-01',
			next: '2026-12-18',
			seen: ['old'],
			rules: IMPORT_RULES
		});
		const { run, calls } = setup({ state, activities: ok([ride('old', '2026-12-12')]) });
		await run({ from: '2026-01-01' });
		expect(calls.activities).toEqual([['2026-12-11', '2026-12-17']]);
		expect(calls.fitFile).toEqual([]);
	});

	it('ignores another athlete’s progress', async () => {
		const other: ImportState = {
			athleteId: 'i2',
			from: '2026-01-01',
			next: '2026-12-18',
			seen: []
		};
		const { run, calls } = setup({ state: memoryImportState(other) });
		await run({ from: '2026-12-15' });
		expect(calls.activities).toEqual([['2026-12-15', '2026-12-17']]);
	});

	it('stores the whole history as one local import run, also when it stops early', async () => {
		const complete = setup({
			activities: ok([ride('a', '2026-12-01'), ride('b', '2026-12-02'), ride('c', '2026-12-16')]),
			files: { a: file, b: file, c: file }
		});
		await complete.run({ from: '2026-11-01' });
		// One run, so analysis and the FTP estimate start once instead of after every file.
		expect(complete.runs).toEqual([['intervals-a.fit', 'intervals-b.fit', 'intervals-c.fit']]);

		const failing = setup({
			activities: ok([ride('a', '2026-12-01'), ride('b', '2026-12-02')]),
			files: { a: file, b: err('offline') }
		});
		expect(await failing.run({ from: '2026-12-01' })).toMatchObject({
			ok: true,
			value: { stopped: { why: 'failure', message: 'offline' } }
		});
		expect(failing.runs).toEqual([['intervals-a.fit']]);
	});

	it('pauses for a ride or the stop button, keeping what it did', async () => {
		let riding = false;
		const { run, state } = setup({
			activities: ok([ride('a', '2026-12-01'), ride('b', '2026-12-02')]),
			files: { a: file, b: file },
			riding: () => riding,
			importer: {
				finish: async () => {},
				importFile: async () => {
					riding = true;
					return ok({ imported: 1, duplicates: 0, skipped: 0, failed: 0, reasons: [] });
				}
			}
		});
		expect(await run({ from: '2026-12-01' })).toMatchObject({
			ok: true,
			value: {
				imported: 1,
				stopped: {
					why: 'ride',
					message: 'Paused for the ride. The import continues from here next time.'
				}
			}
		});
		expect(state.read()).toMatchObject({ ok: true, value: { seen: ['a'] } });

		const controller = new AbortController();
		controller.abort();
		const stopped = await setup().run({ from: '2026-12-01', signal: controller.signal });
		expect(stopped).toMatchObject({
			ok: true,
			value: { imported: 0, complete: false, stopped: { why: 'stop' } }
		});
	});

	it('reports list, storage and import failures', async () => {
		expect(
			await setup({
				activities: err('Intervals.icu asks to wait 30 s before the next request.')
			}).run({ from: '2026-12-01' })
		).toMatchObject({
			ok: true,
			value: {
				stopped: {
					why: 'failure',
					message: 'Intervals.icu asks to wait 30 s before the next request.'
				}
			}
		});
		const broken = { ...memoryImportState(), write: () => err('quota') };
		expect(
			await setup({
				state: broken,
				activities: ok([ride('a', '2026-12-01')]),
				files: { a: file }
			}).run({
				from: '2026-12-01'
			})
		).toMatchObject({
			ok: true,
			value: { stopped: { why: 'failure', message: 'Progress could not be saved: quota' } }
		});
		expect(await setup({ state: broken }).run({ from: '2026-12-01' })).toMatchObject({
			ok: true,
			value: { stopped: { why: 'failure', message: 'Progress could not be saved: quota' } }
		});
		const refusing: ActivityImporter = {
			finish: async () => {},
			importFile: async () => err('storage full')
		};
		expect(
			await setup({
				importer: refusing,
				activities: ok([ride('a', '2026-12-01')]),
				files: { a: file }
			}).run({ from: '2026-12-01' })
		).toMatchObject({ ok: true, value: { stopped: { why: 'failure', message: 'storage full' } } });
	});

	it('refuses to start without a valid day, a link, readable progress or during a ride', async () => {
		expect((await setup().run({ from: '17/12/2026' })).ok).toBe(false);
		expect((await setup().run({ from: '2026-12-18' })).ok).toBe(false);
		expect((await setup({ riding: () => true }).run({ from: '2026-12-01' })).ok).toBe(false);
		expect((await setup({ store: memoryConnectionStore() }).run({ from: '2026-12-01' })).ok).toBe(
			false
		);
		const blocked = { ...memoryConnectionStore(), read: () => err('blocked') };
		expect(await setup({ store: blocked }).run({ from: '2026-12-01' })).toEqual(err('blocked'));
		const unreadable = { ...memoryImportState(), read: () => err('corrupt') };
		expect(await setup({ state: unreadable }).run({ from: '2026-12-01' })).toEqual(err('corrupt'));
	});

	it('refuses a second run while one is already in flight', async () => {
		let release: (() => void) | undefined;
		const gate = new Promise<void>((resolve) => (release = resolve));
		const importer: ActivityImporter = {
			importFile: async () => {
				await gate;
				return ok({ imported: 1, duplicates: 0, skipped: 0, failed: 0, reasons: [] });
			},
			finish: async () => {}
		};
		const { run } = setup({
			activities: ok([ride('a', '2026-12-03')]),
			files: { a: file },
			importer
		});
		const first = run({ from: '2026-12-01' });
		// The first run holds the shared importer; a manual run from Settings must not share
		// its session or close it from underneath.
		expect(await run({ from: '2026-12-01' })).toEqual(err('An import is already running.'));
		release!();
		expect((await first).ok).toBe(true);
		// Once the run ends, a new run is accepted again.
		expect((await run({ from: '2026-12-01' })).ok).toBe(true);
	});

	it('keeps the initial catch-up flag until a run reaches today, then clears it (D7)', async () => {
		const state = memoryImportState({
			athleteId: 'i1',
			from: '2026-08-01',
			next: '2026-08-01',
			seen: [],
			rules: IMPORT_RULES,
			initial: true
		});
		const activities = ok([ride('a', '2026-09-15'), ride('b', '2026-12-10')]);
		// A ride starts after the first file, stopping the run before today.
		let riding = false;
		const importer: ActivityImporter = {
			importFile: async () => {
				riding = true;
				return ok({ imported: 1, duplicates: 0, skipped: 0, failed: 0, reasons: [] });
			},
			finish: async () => {}
		};
		const first = setup({
			state,
			activities,
			files: { a: file, b: file },
			importer,
			riding: () => riding
		});
		const stopped = await first.run({ from: '2026-08-01' });
		expect(stopped.ok && stopped.value.stopped?.why).toBe('ride');
		// The first 90-day window finished, but today was not reached: the flag survives the stop.
		expect(state.read()).toEqual(
			ok({
				athleteId: 'i1',
				from: '2026-08-01',
				next: '2026-10-30',
				seen: [],
				rules: IMPORT_RULES,
				initial: true
			})
		);
		// The next run resumes, reaches today and clears the flag, so later runs are budgeted.
		const second = setup({ state, activities, files: { a: file, b: file } });
		const done = await second.run({ from: '2026-08-01' });
		expect(done.ok && done.value.complete).toBe(true);
		expect(state.read()).toEqual(
			ok({
				athleteId: 'i1',
				from: '2026-08-01',
				next: '2026-12-18',
				seen: [],
				rules: IMPORT_RULES,
				initial: false
			})
		);
	});

	it('clears a legacy state without the flag when a run reaches today (D7)', async () => {
		// Saved before D7: no initial field, still catching up years behind.
		const state = memoryImportState({
			athleteId: 'i1',
			from: '2026-11-01',
			next: '2026-11-01',
			seen: [],
			rules: IMPORT_RULES
		});
		const { run } = setup({
			state,
			activities: ok([ride('a', '2026-11-20')]),
			files: { a: file }
		});
		const result = await run({ from: '2026-11-01' });
		expect(result.ok && result.value.complete).toBe(true);
		// The run that reached today wrote false, so later runs are budgeted again.
		expect(state.read()).toEqual(
			ok({
				athleteId: 'i1',
				from: '2026-11-01',
				next: '2026-12-18',
				seen: [],
				rules: IMPORT_RULES,
				initial: false
			})
		);
	});

	it('keeps a finished import finished across a stopped run (D7)', async () => {
		// A finished import (initial: false) whose athlete re-imports from an earlier day.
		const state = memoryImportState({
			athleteId: 'i1',
			from: '2026-11-15',
			next: '2026-12-18',
			seen: ['a'],
			rules: IMPORT_RULES,
			initial: false
		});
		let riding = false;
		const importer: ActivityImporter = {
			importFile: async () => {
				riding = true;
				return ok({ imported: 1, duplicates: 0, skipped: 0, failed: 0, reasons: [] });
			},
			finish: async () => {}
		};
		const { run } = setup({
			state,
			activities: ok([ride('b1', '2026-11-20'), ride('b2', '2026-12-10')]),
			files: { b1: file, b2: file },
			importer,
			riding: () => riding
		});
		const stopped = await run({ from: '2026-08-01' });
		expect(stopped.ok && stopped.value.stopped?.why).toBe('ride');
		// The finished flag survives the stop: the next run stays budgeted.
		expect(state.read()).toEqual(
			ok({
				athleteId: 'i1',
				from: '2026-08-01',
				next: '2026-10-30',
				// That window did not finish, so the note stays.
				seen: ['a', 'b1'],
				rules: IMPORT_RULES,
				initial: false
			})
		);
	});

	const finished: ImportState = {
		athleteId: 'i1',
		from: '2026-11-01',
		next: '2026-12-18',
		seen: [],
		initial: false,
		rules: IMPORT_RULES
	};

	it('imports rides this app sent from another device, also when an older version passed over them', async () => {
		const own = (id: string, recording: string) =>
			ride(id, '2026-11-20', { externalId: `toomanywatts:${recording}` });
		const { run, names, calls } = setup({
			// Saved by an older version: no rules, and both noted as handled.
			state: memoryImportState({ ...finished, rules: undefined, seen: ['phone', 'here', 'gone'] }),
			activities: ok([own('phone', 'r1'), own('here', 'r2'), ride('gone', '2026-11-21')]),
			files: { phone: file, here: file, gone: file },
			local: memoryLocalActivities([{ id: 'r2', startedAt: 0, sport: 'ride', named: true }])
		});
		expect(await run({ from: '2026-11-01' })).toMatchObject(ok({ imported: 1, skipped: 1 }));
		expect(names).toEqual(['intervals-phone.fit']);
		// The whole history once, then the last week again.
		await run({ from: '2026-11-01' });
		expect(calls.activities).toEqual([
			['2026-11-01', '2026-12-17'],
			['2026-12-11', '2026-12-17']
		]);
	});

	it.each([
		['swims and rows, by rules from before both', 2, ['old-swim', 'old-row']],
		['only rows, by rules that knew swims', 3, ['old-row']]
	])('retakes %s, without fetching handled rides again', async (_name, rules, fetched) => {
		const state = memoryImportState({
			...finished,
			rules,
			seen: ['old-swim', 'old-row', 'old-ride']
		});
		const { run, calls, names } = setup({
			state,
			activities: ok([
				ride('old-swim', '2026-11-20', { type: 'Swim' }),
				ride('old-row', '2026-11-20', { type: 'Rowing' }),
				ride('old-ride', '2026-11-20')
			]),
			files: { 'old-swim': file, 'old-row': file, 'old-ride': file }
		});
		expect(await run({ from: '2026-11-01' })).toMatchObject(
			ok({ imported: fetched.length, complete: true })
		);
		expect(names).toEqual(fetched.map((id) => `intervals-${id}.fit`));
		expect(calls.fitFile).toEqual(fetched);
		const saved = state.read();
		expect(saved.ok).toBe(true);
		if (saved.ok) {
			expect(saved.value).not.toHaveProperty('retake');
			expect(saved.value).not.toHaveProperty('retaken');
		}
	});

	it('remembers retaken swims when an interrupted catch-up resumes', async () => {
		const state = memoryImportState({
			athleteId: 'i1',
			from: '2026-11-01',
			next: '2026-11-01',
			seen: ['a', 'b'],
			rules: IMPORT_RULES,
			retake: ['swim'],
			initial: true
		});
		const { run, calls } = setup({
			state,
			activities: ok([
				ride('a', '2026-11-20', { type: 'Swim' }),
				ride('b', '2026-11-21', { type: 'Swim' })
			]),
			files: { a: file, b: { ok: false, error: 'down', scope: 'server' } },
			fitFiles: { ok: false, error: 'bulk down', scope: 'server' }
		});
		expect(await run({ from: '2026-11-01' })).toMatchObject(
			ok({ complete: false, stopped: { why: 'failure' } })
		);
		expect(state.read()).toMatchObject(ok({ retaken: ['a'], stuck: 'b' }));
		expect(await run({ from: '2026-11-01' })).toMatchObject(ok({ complete: true, failed: 1 }));
		expect(calls.fitFile).toEqual(['a', 'b', 'b']);
		const saved = state.read();
		expect(saved.ok).toBe(true);
		if (saved.ok) {
			expect(saved.value).not.toHaveProperty('retake');
			expect(saved.value).not.toHaveProperty('retaken');
		}
	});

	it('fetches no file of an activity that is here', async () => {
		const { run, calls } = setup({
			activities: ok([ride('a', '2026-12-01'), ride('b', '2026-12-02'), ride('c', '2026-12-03')]),
			files: { c: file },
			local: memoryLocalActivities(
				[1, 2].map((day) => ({
					id: `r${day}`,
					startedAt: new Date(2026, 11, day, 8).getTime(),
					sport: 'ride',
					named: true
				}))
			)
		});
		expect(await run({ from: '2026-12-01' })).toMatchObject(
			ok({ imported: 1, duplicates: 2, skipped: 0 })
		);
		expect([...calls.fitFile, ...calls.fitFiles.flat()]).toEqual(['c']);
	});

	it('keeps a note of an old activity that is not here, such as a deleted one', async () => {
		const state = memoryImportState({ ...finished, rules: undefined, seen: ['deleted', 'hike'] });
		const { run, calls } = setup({
			state,
			activities: ok([ride('deleted', '2026-11-20'), ride('hike', '2026-11-21', { type: 'Hike' })])
		});
		await run({ from: '2026-11-01' });
		expect(calls.fitFile).toEqual([]);
		expect(state.read()).toMatchObject(ok({ seen: ['deleted'] }));
	});

	it('does not walk back when runs of a finished import are cut short', async () => {
		const state = memoryImportState(finished);
		for (let i = 0; i < 3; i++) {
			const { run, calls } = setup({
				state,
				activities: ok([ride('a', '2026-12-12'), ride('b', '2026-12-13')]),
				files: { a: file, b: { ok: false, error: 'down' } }
			});
			await run({ from: '2026-11-01' });
			expect(calls.activities[0]).toEqual(['2026-12-11', '2026-12-17']);
		}
		expect(state.read()).toMatchObject(ok({ next: '2026-12-18' }));
	});

	it('stops at once when asked while a request is under way, and stores nothing after it', async () => {
		for (const slow of ['activities', 'fitFile'] as const) {
			const state = memoryImportState();
			const stop = new AbortController();
			const { gateway } = scriptedIntervalsGateway({ activities: ok([ride('a', '2026-12-01')]) });
			const fake = memoryActivityImporter();
			const result = await ImportHistory({
				gateway: {
					...gateway,
					[slow]: () => {
						setTimeout(() => stop.abort(), 1);
						return new Promise(() => {});
					}
				},
				store: memoryConnectionStore(connection),
				state,
				importer: fake.importer,
				local: memoryLocalActivities(),
				bus: new EventBus(),
				clock: { now: () => now },
				riding: () => false
			})({ from: '2026-12-01', signal: stop.signal });
			expect(result).toMatchObject(ok({ imported: 0, stopped: { why: 'stop' } }));
			expect(fake.names).toEqual([]);
			expect(state.read()).toEqual(ok(null));
		}
	});

	it('stops when the activities on this device cannot be read', async () => {
		const { run } = setup({
			activities: ok([ride('a', '2026-12-01')]),
			local: { list: async () => err('Blocked.') }
		});
		expect(await run({ from: '2026-12-01' })).toMatchObject(
			ok({ stopped: { why: 'failure', message: 'Blocked.' } })
		);
	});
});
