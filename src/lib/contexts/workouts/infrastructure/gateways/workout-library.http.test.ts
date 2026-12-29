// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { httpWorkoutLibrary } from './workout-library.http';

const entry = {
	id: 'library:endurance-60',
	sport: 'ride',
	title: 'Endurance 60',
	category: 'endurance',
	durationMin: 60,
	tssAtFtp: 42.3,
	if: 0.65,
	difficulty: 'easy',
	emphasis: 'endurance',
	loadMethod: 'powerTSS',
	zones: [0, 3600, 0, 0, 0, 0, 0],
	tags: []
};
const document = {
	version: '0.4.0',
	sport: 'cycling',
	title: 'Endurance 60',
	content: [
		{
			type: 'step',
			volume: { type: 'constant', quantity: 'duration', value: 3600 },
			intensity: { type: 'constant', quantity: 'power', value: { percent: 65, of: 'ftp' } }
		}
	]
};
const gzip = async (value: unknown) =>
	new Uint8Array(
		await new Response(
			new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('gzip'))
		).arrayBuffer()
	);

it('loads the gzipped index once and builds a rideable workout from its category file', async () => {
	const files: Record<string, Uint8Array> = {
		'/workouts/index.json.gz': await gzip([entry]),
		'/workouts/endurance.json.gz': await gzip({ [entry.id]: document })
	};
	const fetchFile = vi.fn(async (url: string) => new Response(files[url] as BodyInit));
	const library = httpWorkoutLibrary(fetchFile);

	expect(await library.index()).toMatchObject({
		ok: true,
		value: [{ id: entry.id, tssAtFtp: 42.3 }]
	});
	expect(await library.get(entry.id)).toMatchObject({
		ok: true,
		value: {
			id: entry.id,
			sport: 'ride',
			trainingIntensity: 'easy',
			steps: [{ minutes: 60, percent: 65 }]
		}
	});
	expect(await library.get('library:not-there')).toEqual({ ok: true, value: null });
	expect(fetchFile.mock.calls.map(([url]) => url)).toEqual([
		'/workouts/index.json.gz',
		'/workouts/endurance.json.gz'
	]);
});

it('accepts a body the server already decompressed', async () => {
	const library = httpWorkoutLibrary(async () => new Response(JSON.stringify([entry])));
	expect((await library.index()).ok).toBe(true);
});

it('retries the plain .json name when the Android build packed the file decompressed', async () => {
	const files: Record<string, string> = {
		'/workouts/index.json': JSON.stringify([entry]),
		'/workouts/endurance.json': JSON.stringify({ [entry.id]: document })
	};
	const fetchFile = vi.fn(async (url: string) =>
		url in files ? new Response(files[url]) : new Response('', { status: 404 })
	);
	const library = httpWorkoutLibrary(fetchFile);

	expect(await library.index()).toMatchObject({ ok: true, value: [{ id: entry.id }] });
	expect(await library.get(entry.id)).toMatchObject({
		ok: true,
		value: { id: entry.id, steps: [{ minutes: 60, percent: 65 }] }
	});
	expect(fetchFile.mock.calls.map(([url]) => url)).toEqual([
		'/workouts/index.json.gz',
		'/workouts/index.json',
		'/workouts/endurance.json.gz',
		'/workouts/endurance.json'
	]);
});

it('reports an offline failure and retries later instead of caching it', async () => {
	let online = false;
	const library = httpWorkoutLibrary(async () => {
		if (!online) throw new TypeError('Failed to fetch');
		return new Response(JSON.stringify([entry]));
	});
	expect(await library.index()).toEqual({
		ok: false,
		error: 'Workout library is unavailable (Failed to fetch). Connect once to load it.'
	});
	online = true;
	expect((await library.index()).ok).toBe(true);
});

it('rejects a category file that is not a document object', async () => {
	const files: Record<string, Uint8Array> = {
		'/workouts/index.json.gz': await gzip([entry]),
		'/workouts/endurance.json.gz': await gzip([])
	};
	const library = httpWorkoutLibrary(async (url: string) => new Response(files[url] as BodyInit));
	expect(await library.get(entry.id)).toEqual({
		ok: false,
		error: 'Workout library endurance file is invalid.'
	});
});

it('rejects HTTP errors and corrupt index rows honestly', async () => {
	expect(await httpWorkoutLibrary(async () => new Response('', { status: 404 })).index()).toEqual({
		ok: false,
		error: 'Workout library returned HTTP 404.'
	});
	const duplicate = httpWorkoutLibrary(async () => new Response(JSON.stringify([entry, entry])));
	expect(await duplicate.index()).toEqual({
		ok: false,
		error: 'Workout library index row 2 is invalid.'
	});
});

it('never follows a redirect or fills the browser cache by default', async () => {
	const fetched = vi.fn(async (_url: string, _init?: RequestInit) => new Response('[]'));
	vi.stubGlobal('fetch', fetched);
	try {
		expect(await httpWorkoutLibrary().index()).toEqual({ ok: true, value: [] });
		expect(fetched).toHaveBeenCalledWith(
			'/workouts/index.json.gz',
			expect.objectContaining({ redirect: 'error', cache: 'no-store' })
		);
	} finally {
		vi.unstubAllGlobals();
	}
});
