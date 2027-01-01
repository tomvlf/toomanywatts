// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { gzipSync, strToU8 } from 'fflate';
import { expect, it, vi } from 'vitest';
import { zipEntries } from '$lib/formats/zip';
import type { Result } from '$lib/shared-kernel/types';
import type { ImportEntry } from '../../domain/model';
import type { StravaAck, StravaReply, StravaRequest } from './strava.codec.worker';

/** Narrow the worker reply to its entries; an error reply is a failed test. */
const entries = (reply: Result<readonly ImportEntry[]>): readonly ImportEntry[] => {
	if (!reply.ok) throw new Error(reply.error);
	return reply.value;
};

const fixture = (name: string) =>
	new Uint8Array(
		readFileSync(new URL('../../../../formats/__fixtures__/' + name, import.meta.url))
	);

/** A chosen file and the worker-only reader of its parts, which Node does not have. */
const file = (bytes: Uint8Array) =>
	({ size: bytes.length, slice: (from: number, to: number) => bytes.slice(from, to) }) as never;
class FileReaderSyncFake {
	readAsArrayBuffer(part: unknown) {
		return (part as Uint8Array).buffer;
	}
}

const start = Date.parse('2026-01-01T10:00:00Z');

/** Fresh module state per test: the worker binds its handler on import. */
async function load() {
	vi.resetModules();
	await import('./strava.codec.worker');
}

type Scope = {
	postMessage: ReturnType<typeof vi.fn>;
	onmessage: (event: MessageEvent<StravaRequest | StravaAck>) => void;
};

async function scope(): Promise<Scope> {
	const bound: Scope = { postMessage: vi.fn(), onmessage: () => {} };
	vi.stubGlobal('FileReaderSync', FileReaderSyncFake);
	vi.stubGlobal('self', bound);
	try {
		await load();
	} catch (error) {
		vi.unstubAllGlobals();
		throw error;
	}
	return bound;
}

it('decodes a bulk export archive into stored-ready activities and honest skips', async () => {
	const worker = await scope();
	try {
		worker.onmessage(
			new MessageEvent('message', { data: { zip: file(fixture('strava-export.zip')) } })
		);
		const [reply] = worker.postMessage.mock.lastCall! as [Result<readonly ImportEntry[]>];
		const [ride, run, swim, hike] = entries(reply);
		expect(ride).toMatchObject({
			ok: true,
			activity: {
				filename: 'activities/101.fit.gz',
				sport: 'ride',
				startedAt: start,
				endedAt: start + 1000,
				segments: [{ points: [{ at: start, speedMps: 8.5 }] }]
			}
		});
		if (!ride.ok) throw new Error('The ride entry was not decoded.');
		expect(ride.activity.samples[0]).toMatchObject({
			at: start,
			power: 180,
			hr: 135,
			speedMps: 8.5
		});
		expect(ride.activity.samples).toHaveLength(2);
		expect(ride.activity.segments[0].points[0].elevation).toBeCloseTo(12.4, 1);
		// FIT stores quantized semicircle coordinates; the decoded degrees stay close.
		expect(ride.activity.segments[0].points[0].lat).toBeCloseTo(51, 5);
		expect(ride.activity.segments[0].points[0].lng).toBeCloseTo(4, 5);
		expect(run).toMatchObject({
			ok: true,
			activity: {
				filename: 'activities/102.gpx',
				sport: 'run',
				startedAt: Date.parse('2026-01-02T08:00:00Z'),
				endedAt: Date.parse('2026-01-02T08:00:02Z')
			}
		});
		if (!run.ok) throw new Error('The run entry was not decoded.');
		// This file has no sensors and no speed; the path still gives the run its pace.
		expect(run.activity.samples).toHaveLength(3);
		for (const { speedMps, power, hr } of run.activity.samples) {
			expect(speedMps).toBeGreaterThan(0);
			expect([power, hr]).toEqual([null, null]);
		}
		expect(run.activity.segments).toHaveLength(1);
		expect(run.activity.segments[0].points).toHaveLength(3);
		expect(run.activity.segments[0].points[0]).toMatchObject({
			lat: 51,
			lng: 4,
			speedMps: null,
			elevation: 12.2
		});
		expect(swim).toMatchObject({ ok: true, activity: { sport: 'swim' } });
		expect(hike).toMatchObject({ ok: false, kind: 'skipped' });
	} finally {
		vi.unstubAllGlobals();
	}
});

it('decodes one single activity file with its own sport, defaulting like legacy records', async () => {
	const worker = await scope();
	try {
		worker.onmessage(
			new MessageEvent('message', {
				data: { file: { name: 'morning_run.fit', bytes: fixture('run.fit') } }
			})
		);
		let [reply] = worker.postMessage.mock.lastCall! as [Result<readonly ImportEntry[]>];
		expect(entries(reply)).toHaveLength(1);
		expect(entries(reply)[0]).toMatchObject({ ok: true, activity: { sport: 'run' } });

		worker.postMessage.mockClear();
		const gpx =
			'<gpx><trk><trkseg>' +
			'<trkpt lat="51" lon="4"><time>2026-01-02T08:00:00Z</time></trkpt>' +
			'<trkpt lat="51.0001" lon="4.0002"><time>2026-01-02T08:00:01Z</time></trkpt>' +
			'</trkseg></trk></gpx>';
		worker.onmessage(
			new MessageEvent('message', {
				data: { file: { name: 'route.gpx', bytes: strToU8(gpx) } }
			})
		);
		[reply] = worker.postMessage.mock.lastCall! as [Result<readonly ImportEntry[]>];
		// No sport in the file metadata: ride, like every legacy record.
		expect(entries(reply)[0]).toMatchObject({ ok: true, activity: { sport: 'ride' } });
	} finally {
		vi.unstubAllGlobals();
	}
});

it('reports corrupt archives and files as failures instead of inventing activities', async () => {
	const worker = await scope();
	try {
		worker.onmessage(
			new MessageEvent('message', {
				data: { zip: file(fixture('strava-export.zip').slice(0, 100)) }
			})
		);
		expect(worker.postMessage.mock.lastCall![0].ok).toBe(false);

		worker.postMessage.mockClear();
		worker.onmessage(
			new MessageEvent('message', {
				data: {
					file: { name: 'broken.fit.gz', bytes: gzipSync(strToU8('not a fit file')) }
				}
			})
		);
		expect(worker.postMessage.mock.lastCall![0]).toMatchObject({
			ok: true,
			value: [{ ok: false, kind: 'failed', filename: 'broken.fit.gz' }]
		});

		worker.postMessage.mockClear();
		const timeLess =
			'<gpx><trk><trkseg>' +
			'<trkpt lat="51" lon="4"/>' +
			'<trkpt lat="51.0001" lon="4.0002"/>' +
			'</trkseg></trk></gpx>';
		worker.onmessage(
			new MessageEvent('message', {
				data: { file: { name: 'route.gpx', bytes: strToU8(timeLess) } }
			})
		);
		expect(worker.postMessage.mock.lastCall![0]).toMatchObject({
			ok: true,
			value: [
				{
					ok: false,
					kind: 'failed',
					reason: expect.stringContaining('without timestamps')
				}
			]
		});
	} finally {
		vi.unstubAllGlobals();
	}
});

it('keeps a manifest row without its archive file a failed entry among decoded ones', async () => {
	const worker = await scope();
	try {
		const gpx =
			'<gpx><trk><trkseg>' +
			'<trkpt lat="51" lon="4"><time>2026-01-02T08:00:00Z</time></trkpt>' +
			'<trkpt lat="51.0001" lon="4.0002"><time>2026-01-02T08:00:01Z</time></trkpt>' +
			'</trkseg></trk></gpx>';
		const zip = zipEntries(
			new Map<string, Uint8Array>([
				[
					'activities.csv',
					strToU8('Activity Type,Filename\nRide,activities/gone.fit.gz\nRun,activities/10.gpx\n')
				],
				['activities/10.gpx', strToU8(gpx)]
			])
		);
		worker.onmessage(new MessageEvent('message', { data: { zip: file(zip) } }));
		const [reply] = worker.postMessage.mock.lastCall! as [Result<readonly ImportEntry[]>];
		expect(entries(reply)[0]).toMatchObject({
			ok: false,
			kind: 'failed',
			reason: 'No activities/gone.fit.gz in the archive.'
		});
		expect(entries(reply)[1]).toMatchObject({ ok: true });
	} finally {
		vi.unstubAllGlobals();
	}
});

it('posts decode progress before the single final result, first and last always', async () => {
	const worker = await scope();
	try {
		worker.onmessage(
			new MessageEvent('message', { data: { zip: file(fixture('strava-export.zip')) } })
		);
		const replies = worker.postMessage.mock.calls.map(([reply]) => reply as StravaReply);
		const progress = replies.filter((reply) => 'progress' in reply);
		// The fixture decodes within one interval: the total, then completion, nothing between.
		expect(progress).toEqual([
			{ progress: { done: 0, total: 4 } },
			{ progress: { done: 4, total: 4 } }
		]);
		expect(replies.at(-1)).toMatchObject({ ok: true });
		expect(replies.filter((reply) => 'ok' in reply)).toHaveLength(1);
	} finally {
		vi.unstubAllGlobals();
	}
});

it('forwards intermediate progress once the interval has passed', async () => {
	const worker = await scope();
	const { PROGRESS_INTERVAL_MS } = await import('./strava.codec.worker');
	let now = 0;
	const clock = vi
		.spyOn(performance, 'now')
		.mockImplementation(() => (now += PROGRESS_INTERVAL_MS));
	try {
		worker.onmessage(
			new MessageEvent('message', { data: { zip: file(fixture('strava-export.zip')) } })
		);
		const done = worker.postMessage.mock.calls
			.map(([reply]) => reply as StravaReply)
			.flatMap((reply) => ('progress' in reply ? [reply.progress.done] : []));
		expect(done).toEqual([0, 1, 2, 3, 4]);
	} finally {
		clock.mockRestore();
		vi.unstubAllGlobals();
	}
});

it('posts no progress for a single activity file', async () => {
	const worker = await scope();
	try {
		worker.onmessage(
			new MessageEvent('message', {
				data: { file: { name: 'ride.fit', bytes: fixture('ride.fit') } }
			})
		);
		expect(worker.postMessage).toHaveBeenCalledTimes(1);
	} finally {
		vi.unstubAllGlobals();
	}
});

it('streams an archive in batches and decodes further only after each ack', async () => {
	const worker = await scope();
	const ack = () => worker.onmessage(new MessageEvent('message', { data: { next: true } }));
	try {
		const zip = fixture('strava-export.zip');
		worker.onmessage(
			new MessageEvent('message', {
				data: { zip: file(zip), limits: { entries: 2, points: 1_000_000 } }
			})
		);
		const posted = () => worker.postMessage.mock.calls.map(([reply]) => reply as StravaReply);
		// The first batch is full: the worker stops instead of decoding the rest of the archive.
		expect(posted().filter((reply) => !('progress' in reply))).toEqual([
			{
				batch: [expect.objectContaining({ ok: true }), expect.objectContaining({ ok: true })],
				total: 4
			}
		]);
		worker.postMessage.mockClear();
		ack();
		expect(posted().filter((reply) => !('progress' in reply))).toEqual([
			{
				batch: [expect.objectContaining({ ok: true }), expect.objectContaining({ ok: false })],
				total: 4
			}
		]);
		expect(posted()).toContainEqual({ progress: { done: 4, total: 4 } });
		worker.postMessage.mockClear();
		ack();
		// Nothing left: the final result carries no further entries; a late ack posts nothing.
		expect(posted()).toEqual([{ ok: true, value: [] }]);
		worker.postMessage.mockClear();
		ack();
		expect(worker.postMessage).not.toHaveBeenCalled();
	} finally {
		vi.unstubAllGlobals();
	}
});

it('closes a batch early once its samples and track points reach the limit', async () => {
	const worker = await scope();
	try {
		worker.onmessage(
			new MessageEvent('message', {
				data: { zip: file(fixture('strava-export.zip')), limits: { entries: 100, points: 1 } }
			})
		);
		const batches = worker.postMessage.mock.calls
			.map(([reply]) => reply as StravaReply)
			.filter((reply) => 'batch' in reply);
		// The ride alone carries samples and points, so it fills a batch by itself.
		expect(batches).toEqual([
			{
				batch: [
					expect.objectContaining({
						ok: true,
						activity: expect.objectContaining({ sport: 'ride' })
					})
				],
				total: 4
			}
		]);
	} finally {
		vi.unstubAllGlobals();
	}
});
