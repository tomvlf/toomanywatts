// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { gzipSync, strToU8 } from 'fflate';
import { expect, it, vi } from 'vitest';
import { zipEntries } from '$lib/formats/zip';
import type { Result } from '$lib/shared-kernel/types';
import type { ImportEntry } from '../../domain/model';
import type { StravaRequest } from './strava.codec.worker';

/** Narrow the worker reply to its entries; an error reply is a failed test. */
const entries = (reply: Result<readonly ImportEntry[]>): readonly ImportEntry[] => {
	if (!reply.ok) throw new Error(reply.error);
	return reply.value;
};

const fixture = (name: string) =>
	new Uint8Array(
		readFileSync(new URL('../../../../formats/__fixtures__/' + name, import.meta.url))
	);
const start = Date.parse('2026-01-01T10:00:00Z');

/** Fresh module state per test: the worker binds its handler on import. */
async function load() {
	vi.resetModules();
	await import('./strava.codec.worker');
}

type Scope = {
	postMessage: ReturnType<typeof vi.fn>;
	onmessage: (event: MessageEvent<StravaRequest>) => void;
};

async function scope(): Promise<Scope> {
	const bound: Scope = { postMessage: vi.fn(), onmessage: () => {} };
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
		worker.onmessage(new MessageEvent('message', { data: { zip: fixture('strava-export.zip') } }));
		const [reply] = worker.postMessage.mock.calls[0] as [Result<readonly ImportEntry[]>];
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
				endedAt: Date.parse('2026-01-02T08:00:02Z'),
				samples: []
			}
		});
		if (!run.ok) throw new Error('The run entry was not decoded.');
		expect(run.activity.segments).toHaveLength(1);
		expect(run.activity.segments[0].points).toHaveLength(3);
		expect(run.activity.segments[0].points[0]).toMatchObject({
			lat: 51,
			lng: 4,
			speedMps: null,
			elevation: 12.2
		});
		expect(swim).toMatchObject({ ok: false, kind: 'skipped' });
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
		let [reply] = worker.postMessage.mock.calls[0] as [Result<readonly ImportEntry[]>];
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
		[reply] = worker.postMessage.mock.calls[0] as [Result<readonly ImportEntry[]>];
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
			new MessageEvent('message', { data: { zip: fixture('strava-export.zip').slice(0, 100) } })
		);
		expect(worker.postMessage.mock.calls[0][0].ok).toBe(false);

		worker.postMessage.mockClear();
		worker.onmessage(
			new MessageEvent('message', {
				data: {
					file: { name: 'broken.fit.gz', bytes: gzipSync(strToU8('not a fit file')) }
				}
			})
		);
		expect(worker.postMessage.mock.calls[0][0]).toMatchObject({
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
		expect(worker.postMessage.mock.calls[0][0]).toMatchObject({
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
		worker.onmessage(new MessageEvent('message', { data: { zip } }));
		const [reply] = worker.postMessage.mock.calls[0] as [Result<readonly ImportEntry[]>];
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
