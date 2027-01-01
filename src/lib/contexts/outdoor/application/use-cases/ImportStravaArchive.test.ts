// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { EventBus } from '$lib/shared-kernel/events';
import { type StravaImporter } from '../../domain/ports';
import { fakeStravaImporter } from '../../domain/memory';
import type { ImportEntry, ImportedActivity } from '../../domain/model';
import { memoryImportedActivityStore, type ImportedActivityStore } from '../dto';
import { ImportStravaArchive, OpenImportSession } from './ImportStravaArchive';

const start = Date.parse('2026-01-01T10:00:00Z');
const clock = fixedClock(start + 86_400_000);

/** One ready-to-store entry around a decoded activity. */
const ready = (value: ImportedActivity): ImportEntry => ({ ok: true, activity: value });

const activity = (overrides: Partial<ImportedActivity> = {}): ImportedActivity => ({
	filename: 'activities/1.fit.gz',
	sport: 'ride',
	startedAt: start,
	endedAt: start + 60_000,
	samples: [{ at: start, power: 200, speedMps: 8, grade: null, hr: 130, cadence: 90 }],
	segments: [
		{
			points: [
				{
					lat: 51,
					lng: 4,
					at: start,
					elevation: 12,
					accuracy: null,
					speedMps: 8,
					paused: false,
					grade: null
				}
			]
		}
	],
	twentyMinuteWatts: null,
	...overrides
});

/** In-memory ImportedActivityStore: fixed identities plus every saved bundle. */
function memoryStore(existing: readonly { startedAt: number; sport: string }[] = []) {
	const store = memoryImportedActivityStore(existing);
	return { store, saved: store.saved };
}

function harness(options: {
	entries?: readonly ImportEntry[];
	file?: ImportEntry;
	existing?: readonly { startedAt: number; sport: string }[];
	store?: ImportedActivityStore;
	importer?: StravaImporter;
	batchSize?: number;
	failAfter?: { batches: number; error: string };
}) {
	const bus = new EventBus();
	const importer =
		options.importer ??
		fakeStravaImporter({
			archive: ok(options.entries ?? []),
			file: options.file !== undefined ? ok(options.file) : err('No scripted file.'),
			batchSize: options.batchSize,
			failAfter: options.failAfter
		});
	const memory = memoryStore(options.existing);
	const ids = [
		...['track-a', 'recording-a', 'track-b', 'recording-b', 'track-c', 'recording-c'],
		...['track-d', 'recording-d']
	];
	const events: string[] = [];
	bus.on('ImportStarted', ({ total }) => events.push(`started:${total}`));
	bus.on('ImportProgress', ({ done, total }) => events.push(`progress:${done}/${total}`));
	bus.on('ImportFinished', (counts) =>
		events.push(
			`finished:${counts.imported}/${counts.duplicates}/${counts.skipped}/${counts.failed}`
		)
	);
	bus.on('TrackSaved', ({ id }) => events.push(`saved:${id}`));
	const run = ImportStravaArchive({
		importer,
		store: options.store ?? memory.store,
		bus,
		newId: () => ids.shift() ?? 'id-run-out',
		clock
	});
	return { run, bus, events, saved: memory.saved, completed: memory.store.completed };
}

const refused = (reason: string, kind: 'skipped' | 'failed' = 'failed'): ImportEntry => ({
	ok: false,
	kind,
	filename: 'activities/9.fit.gz',
	reason
});

it('imports decoded activities with progress and track events', async () => {
	const { run, events, saved } = harness({
		entries: [
			ready(activity()),
			ready(
				activity({
					filename: 'activities/2.gpx',
					sport: 'run',
					samples: [],
					segments: [],
					startedAt: start + 3600_000,
					endedAt: start + 3700_000
				})
			)
		]
	});
	const result = await run({ source: { zip: new Blob() } });
	expect(result).toEqual(ok({ imported: 2, duplicates: 0, skipped: 0, failed: 0, reasons: [] }));
	expect(saved).toHaveLength(2);
	const [first, second] = saved;
	expect(first.recording).toEqual({
		id: 'recording-a',
		sport: 'ride',
		recordedAt: start,
		trackId: 'track-a',
		durationMinutes: 1,
		samples: activity().samples
	});
	expect(first.track).toEqual({
		id: 'track-a',
		sport: 'ride',
		startedAt: start,
		status: 'saved',
		segments: activity().segments
	});
	// A file without GPS positions stores the recording alone.
	expect(second.track).toBeUndefined();
	expect(second.recording.trackId).toBeUndefined();
	expect(events).toEqual([
		'started:2',
		'saved:track-a',
		'progress:1/2',
		'progress:2/2',
		'finished:2/0/0/0'
	]);
});

it('skips duplicates by started time and sport, and reports every refused entry', async () => {
	const { run, events, saved } = harness({
		existing: [{ startedAt: start, sport: 'ride' }],
		entries: [
			ready(activity()),
			// Same start, different sport: a distinct activity, not a duplicate.
			ready(activity({ sport: 'run' })),
			refused('Unsupported activity type: Swim', 'skipped'),
			refused('Invalid FIT: bad header')
		]
	});
	const result = await run({ source: { zip: new Blob() } });
	expect(result.ok && result.value).toEqual({
		imported: 1,
		duplicates: 1,
		skipped: 1,
		failed: 1,
		reasons: [
			{ filename: 'activities/1.fit.gz', reason: 'Already imported.' },
			{ filename: 'activities/9.fit.gz', reason: 'Unsupported activity type: Swim' },
			{ filename: 'activities/9.fit.gz', reason: 'Invalid FIT: bad header' }
		]
	});
	expect(saved).toHaveLength(1);
	expect(events).toContain('finished:1/1/1/1');
});

it('counts a failed save as a failed entry and keeps importing the rest', async () => {
	const calls: number[] = [];
	const flaky: ImportedActivityStore = {
		completeEarlier: async () => ok(0),
		deleted: async () => ok([]),
		async identities() {
			return ok([]);
		},
		async saveAll(bundles) {
			calls.push(bundles.length);
			// The batch fails as a whole, then alone only its first activity does.
			return calls.length <= 2 ? err('Importing an activity failed. Quota exceeded.') : ok([]);
		}
	};
	const { run, events } = harness({
		entries: [
			ready(activity()),
			ready(activity({ startedAt: start + 7200_000, endedAt: start + 7260_000 }))
		],
		store: flaky
	});
	const result = await run({ source: { zip: new Blob() } });
	expect(result).toMatchObject(ok({ failed: 1, unsaved: 1, imported: 1 }));
	expect(result.ok && result.value.reasons[0]).toEqual({
		filename: 'activities/1.fit.gz',
		reason: 'Importing an activity failed. Quota exceeded.'
	});
	expect(events).toEqual([
		'started:2',
		'progress:1/2',
		'saved:track-b',
		'progress:2/2',
		'finished:1/0/0/1'
	]);
	// One attempt for the batch, then one per activity to find the one that fails.
	expect(calls).toEqual([2, 1, 1]);
});

it('reports decode and storage failures honestly without emitting progress', async () => {
	const bus = new EventBus();
	const events: string[] = [];
	bus.on('ImportStarted', () => events.push('started'));
	const decoded = ImportStravaArchive({
		importer: fakeStravaImporter({ archive: err('Invalid ZIP: truncated.') }),
		store: memoryStore().store,
		bus,
		newId: () => 'id',
		clock
	});
	expect(await decoded({ source: { zip: new Blob() } })).toEqual(err('Invalid ZIP: truncated.'));
	const unreadable: ImportedActivityStore = {
		completeEarlier: async () => ok(0),
		deleted: async () => ok([]),
		async identities() {
			return err('Reading stored activities failed.');
		},
		async saveAll() {
			return ok([]);
		}
	};
	const stored = ImportStravaArchive({
		importer: fakeStravaImporter({ archive: ok([ready(activity())]) }),
		store: unreadable,
		bus,
		newId: () => 'id',
		clock
	});
	expect(await stored({ source: { zip: new Blob() } })).toEqual(
		err('Reading stored activities failed.')
	);
	const empty = harness({ entries: [] });
	const finished = await empty.run({ source: { zip: new Blob() } });
	expect(finished.ok && finished.value).toEqual({
		imported: 0,
		duplicates: 0,
		skipped: 0,
		failed: 0,
		reasons: []
	});
	// No decoded entry means no per-entry progress, only the honest empty summary.
	expect(empty.events).toEqual(['started:0', 'finished:0/0/0/0']);
	expect(events).toEqual([]);
});

it('imports one single FIT or GPX file through the same path', async () => {
	const single = harness({ file: ready(activity({ filename: 'morning.fit' })) });
	const result = await single.run({
		source: { file: { name: 'morning.fit', bytes: new Uint8Array() } }
	});
	expect(result.ok && result.value.imported).toBe(1);
	expect(single.saved).toHaveLength(1);
	const denied = harness({ file: refused('Invalid FIT: no data') });
	const failure = await denied.run({
		source: { file: { name: 'broken.fit', bytes: new Uint8Array() } }
	});
	// The importer's honest failure becomes one failed entry, not a failed import.
	expect(failure.ok && failure.value.failed).toBe(1);
	expect(failure.ok && failure.value.reasons).toEqual([
		{ filename: 'activities/9.fit.gz', reason: 'Invalid FIT: no data' }
	]);
});

it('reports archive decode progress before storing, and none for a single file', async () => {
	const { run, bus } = harness({ entries: [ready(activity()), refused('Corrupt.')] });
	const phases: string[] = [];
	bus.on('ImportDecoding', ({ done, total }) => phases.push(`decoding:${done}/${total}`));
	bus.on('ImportStarted', ({ total }) => phases.push(`started:${total}`));
	expect((await run({ source: { zip: new Blob() } })).ok).toBe(true);
	expect(phases).toEqual(['decoding:0/2', 'decoding:1/2', 'decoding:2/2', 'started:2']);

	const single = harness({ file: ready(activity()) });
	const decoded: unknown[] = [];
	single.bus.on('ImportDecoding', (progress) => decoded.push(progress));
	const bytes = new Uint8Array();
	expect((await single.run({ source: { file: { name: 'a.fit', bytes } } })).ok).toBe(true);
	expect(decoded).toEqual([]);
});

it('stores an archive batch by batch with progress counted over all rows', async () => {
	const second = activity({ filename: 'activities/2.fit.gz', startedAt: start + 3600_000 });
	const { run, bus, events, saved } = harness({
		batchSize: 2,
		entries: [
			ready(activity()),
			refused('Unsupported activity type: Swim', 'skipped'),
			ready(second),
			// The same activity again, in a later batch: a duplicate, not a second copy.
			ready({ ...second, filename: 'activities/2-copy.fit.gz' })
		]
	});
	const decoding: string[] = [];
	bus.on('ImportDecoding', ({ done, total }) => decoding.push(`${done}/${total}`));
	const result = await run({ source: { zip: new Blob() } });
	expect(result.ok && result.value).toMatchObject({ imported: 2, duplicates: 1, skipped: 1 });
	expect(saved.map(({ recording }) => recording.id)).toEqual(['recording-a', 'recording-b']);
	expect(events).toEqual([
		'started:4',
		'saved:track-a',
		'progress:1/4',
		'progress:2/4',
		'saved:track-b',
		'progress:3/4',
		'progress:4/4',
		'finished:2/1/1/0'
	]);
	// Decoding shows until storing starts; from then on the stored count is the progress.
	expect(decoding).toEqual(['0/4', '1/4', '2/4']);
});

it('keeps the stored batches and says so when decoding stops mid-archive', async () => {
	const { run, events, saved } = harness({
		batchSize: 1,
		failAfter: { batches: 1, error: 'The Strava worker failed.' },
		entries: [ready(activity()), ready(activity({ startedAt: start + 3600_000 }))]
	});
	const result = await run({ source: { zip: new Blob() } });
	expect(result).toEqual(
		err(
			'The Strava worker failed. 1 activity was stored before the import stopped; importing the same file again skips them.'
		)
	);
	expect(saved).toHaveLength(1);
	// The analysis queue resumes on ImportFinished, so it must follow a failure too.
	expect(events).toEqual(['started:2', 'saved:track-a', 'progress:1/2', 'finished:1/0/0/0']);
	const nothingStored = harness({
		batchSize: 1,
		failAfter: { batches: 1, error: 'The Strava worker failed.' },
		entries: [refused('Corrupt.'), ready(activity())]
	});
	expect(await nothingStored.run({ source: { zip: new Blob() } })).toEqual(
		err('The Strava worker failed.')
	);
	expect(nothingStored.events.at(-1)).toBe('finished:0/0/0/1');
});

it('retries a refused activity from a failed batch later in the archive', async () => {
	let refusals = 0;
	const store = memoryImportedActivityStore();
	const once: ImportedActivityStore = {
		completeEarlier: (titles) => store.completeEarlier(titles),
		identities: () => store.identities(),
		deleted: () => store.deleted(),
		saveAll: async (bundles) =>
			refusals++ === 0 ? err('Importing an activity failed. Busy.') : store.saveAll(bundles)
	};
	const { run } = harness({
		batchSize: 1,
		store: once,
		entries: [ready(activity()), ready(activity({ filename: 'activities/1-again.fit.gz' }))]
	});
	const result = await run({ source: { zip: new Blob() } });
	// The first copy was not stored, so the second is imported instead of called a duplicate.
	expect(result.ok && result.value).toMatchObject({ imported: 1, duplicates: 0, failed: 1 });
	expect(store.saved).toHaveLength(1);
});

it('reports every stored activity with its 20-minute best on ImportFinished', async () => {
	const bus = new EventBus();
	const finished: unknown[] = [];
	bus.on('ImportFinished', ({ efforts }) => finished.push(efforts));
	const ids = ['track-a', 'recording-a', 'track-b', 'recording-b', 'recording-c'];
	const run = ImportStravaArchive({
		importer: fakeStravaImporter({
			archive: ok([
				ready(activity({ twentyMinuteWatts: 251.5 })),
				ready(activity({ startedAt: start + 60_000, twentyMinuteWatts: null })),
				// A duplicate is not stored, so its effort is not reported again.
				ready(activity({ twentyMinuteWatts: 300 }))
			])
		}),
		store: memoryImportedActivityStore([]),
		bus,
		newId: () => ids.shift()!,
		clock
	});
	expect((await run({ source: { zip: new Blob() } })).ok).toBe(true);
	expect(finished).toEqual([
		[
			{ recordingId: 'recording-a', sport: 'ride', startedAt: start, twentyMinuteWatts: 251.5 },
			{
				recordingId: 'recording-b',
				sport: 'ride',
				startedAt: start + 60_000,
				twentyMinuteWatts: null
			}
		]
	]);
});

it('announces a run of several files once, with every effort, and closes once', async () => {
	const bus = new EventBus();
	const events: string[] = [];
	const efforts: unknown[] = [];
	bus.on('ImportStarted', ({ total }) => events.push(`started:${total}`));
	bus.on('ImportProgress', ({ done, total }) => events.push(`progress:${done}/${total}`));
	bus.on('ImportFinished', (counts) => {
		events.push(`finished:${counts.imported}/${counts.duplicates}`);
		efforts.push(counts.efforts.map((effort) => effort.recordingId));
	});
	const files: Record<string, ImportEntry> = {
		'a.fit': ready(activity({ segments: [], twentyMinuteWatts: 250 })),
		'b.fit': ready(activity({ segments: [], startedAt: start + 60_000, twentyMinuteWatts: 260 })),
		// The same ride as a.fit: a duplicate across the files of one run.
		'c.fit': ready(activity({ segments: [], twentyMinuteWatts: 250 }))
	};
	const ids = ['recording-a', 'recording-b'];
	const open = OpenImportSession({
		importer: {
			archive: async () => err('No archive.'),
			file: async (name) => ok(files[name])
		},
		store: memoryStore().store,
		bus,
		newId: () => ids.shift() ?? 'id-run-out',
		clock
	});
	const session = await open();
	if (!session.ok) throw new Error(session.error);
	const bytes = new Uint8Array();
	for (const name of ['a.fit', 'b.fit', 'c.fit'])
		await session.value.import({ file: { name, bytes } });
	expect(events).toEqual(['started:1', 'progress:1/1', 'progress:2/2', 'progress:3/3']);
	session.value.close();
	session.value.close();
	expect(events.slice(4)).toEqual(['finished:2/1']);
	expect(efforts).toEqual([['recording-a', 'recording-b']]);
});

it('closes a run that stored nothing without announcing it', async () => {
	const bus = new EventBus();
	const events: string[] = [];
	bus.on('ImportFinished', () => events.push('finished'));
	const session = await OpenImportSession({
		importer: fakeStravaImporter({ archive: ok([]), file: err('Unreadable.') }),
		store: memoryStore().store,
		bus,
		newId: () => 'id',
		clock
	})();
	if (!session.ok) throw new Error(session.error);
	expect(await session.value.import({ file: { name: 'x.fit', bytes: new Uint8Array() } })).toEqual(
		err('Unreadable.')
	);
	session.value.close();
	expect(events).toEqual([]);
});

it('stores the activity title, and a source title over the file name', async () => {
	const archive = harness({ entries: [ready(activity({ name: 'Zone 2' }))] });
	await archive.run({ source: { zip: new Blob() } });
	expect(archive.saved[0]?.recording.name).toBe('Zone 2');
	const untitled = harness({ entries: [ready(activity())] });
	await untitled.run({ source: { zip: new Blob() } });
	expect(untitled.saved[0]?.recording).not.toHaveProperty('name');
	const file = harness({ file: ready(activity({ name: 'GPX name' })) });
	await file.run({
		source: { file: { name: 'a.fit', bytes: new Uint8Array(), title: ' Commute ' } }
	});
	expect(file.saved[0]?.recording.name).toBe('Commute');
});

it('gives an activity imported before without a title the title found now', async () => {
	const { run, completed } = harness({
		existing: [
			{ startedAt: start, sport: 'ride' },
			{ startedAt: start + 60_000, sport: 'ride' }
		],
		entries: [
			ready(activity({ name: 'Toertje van West-Vlaanderen' })),
			ready(activity({ startedAt: start + 60_000 }))
		]
	});
	const result = await run({ source: { zip: new Blob() } });
	expect(result.ok && result.value.duplicates).toBe(2);
	expect(completed).toEqual([
		{ startedAt: start, sport: 'ride', name: 'Toertje van West-Vlaanderen' }
	]);
});

it('gives an activity imported before without a kind the kind found now', async () => {
	const { run, completed } = harness({
		existing: [{ startedAt: start, sport: 'ride' }],
		entries: [ready(activity({ kind: 'gravel' }))]
	});
	const result = await run({ source: { zip: new Blob() } });
	expect(result.ok && result.value.duplicates).toBe(1);
	expect(completed).toEqual([{ startedAt: start, sport: 'ride', kind: 'gravel' }]);
});

it('reports titles that could not be added without failing the import', async () => {
	const store = memoryImportedActivityStore([{ startedAt: start, sport: 'ride' }]);
	const failing: ImportedActivityStore = {
		...store,
		completeEarlier: async () => err('Storage blocked.')
	};
	const { run } = harness({ store: failing, entries: [ready(activity({ name: 'Zone 2' }))] });
	const result = await run({ source: { zip: new Blob() } });
	expect(result.ok && result.value.reasons).toContainEqual({
		filename: null,
		reason: 'Titles and kinds of activities imported before could not be added: Storage blocked.'
	});
});

it('knows a ride recorded here when another service returns it in whole seconds', async () => {
	const { run } = harness({
		entries: [ready(activity()), ready(activity({ startedAt: start + 60_000 }))],
		store: memoryStore([{ startedAt: start + 789, sport: 'ride' }]).store
	});
	expect(await run({ source: { zip: new Blob() } })).toMatchObject(
		ok({ duplicates: 1, imported: 1 })
	);
});

it('leaves deleted activities alone in the background, and imports them when chosen by hand', async () => {
	const deps = (store: ImportedActivityStore) => ({
		importer: fakeStravaImporter({ archive: ok([]), file: ok(ready(activity())) }),
		store,
		bus: new EventBus(),
		newId: () => 'id',
		clock
	});
	const gone = [{ startedAt: start + 999, sport: 'ride' }];
	const source = { file: { name: 'a.fit', bytes: new Uint8Array() } };
	const background = await OpenImportSession(deps(memoryImportedActivityStore([], gone)))({
		leaveDeleted: true
	});
	if (!background.ok) throw new Error(background.error);
	expect(await background.value.import(source)).toMatchObject(
		ok({ imported: 0, skipped: 1, reasons: [{ reason: 'Deleted on this device.' }] })
	);
	const byHand = { ...memoryImportedActivityStore([], gone), deleted: async () => err('unused') };
	expect(
		await ImportStravaArchive(deps({ ...byHand, saveAll: async () => ok([]) }))({ source })
	).toMatchObject(ok({ imported: 1 }));
	expect(await OpenImportSession(deps(byHand))({ leaveDeleted: true })).toEqual(err('unused'));
});

it('counts what somebody else stored meanwhile as a duplicate', async () => {
	const { run, events } = harness({
		entries: [ready(activity())],
		store: { ...memoryImportedActivityStore(), saveAll: async ([one]) => ok([one.recording.id]) }
	});
	expect(await run({ source: { zip: new Blob() } })).toMatchObject(
		ok({ imported: 0, duplicates: 1, skipped: 0 })
	);
	expect(events).not.toContain('saved:track-a');
});

it('stores an activity with an impossible date and says so', async () => {
	const odd = activity({ startedAt: Date.UTC(1989, 11, 31), filename: 'odd.fit' });
	const { run } = harness({ entries: [ready(odd)] });
	expect(await run({ source: { zip: new Blob() } })).toMatchObject({
		value: {
			imported: 1,
			reasons: [{ filename: 'odd.fit', reason: expect.stringContaining('dated 1989-12-31') }]
		}
	});
});
