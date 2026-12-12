// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { zipEntries } from '$lib/formats/zip';
import type { GpxRequest } from './gpx.codec.worker';

const GPX =
	'<gpx><trk><name>Loop</name><trkseg>' +
	'<trkpt lat="51" lon="4"><ele>12</ele><time>2026-01-01T10:00:00Z</time></trkpt>' +
	'<trkpt lat="51.0001" lon="4.0002"/>' +
	'</trkseg></trk></gpx>';

/** Fresh module state per test: the worker binds its handler on import. */
async function load(scope: {
	postMessage: ReturnType<typeof vi.fn>;
	onmessage: (event: MessageEvent<GpxRequest>) => void;
}) {
	vi.resetModules();
	await import('./gpx.codec.worker');
}

it('parses one GPX document', async () => {
	const scope = { postMessage: vi.fn(), onmessage: (_: MessageEvent<GpxRequest>) => {} };
	vi.stubGlobal('self', scope);
	try {
		await load(scope);
		scope.onmessage(new MessageEvent('message', { data: { xml: GPX } }));
		expect(scope.postMessage.mock.calls[0][0]).toMatchObject({
			ok: true,
			value: {
				name: 'Loop',
				sport: null,
				segments: [
					[
						{ lat: 51, lng: 4, alt: 12, time: Date.parse('2026-01-01T10:00:00Z') },
						{ lat: 51.0001, lng: 4.0002, alt: null, time: null }
					]
				]
			}
		});
	} finally {
		vi.unstubAllGlobals();
	}
});

it('imports the single GPX file inside a Strava-style archive', async () => {
	const scope = { postMessage: vi.fn(), onmessage: (_: MessageEvent<GpxRequest>) => {} };
	vi.stubGlobal('self', scope);
	try {
		await load(scope);
		const zip = zipEntries(new Map([['activities/ride.gpx', new TextEncoder().encode(GPX)]]));
		scope.onmessage(new MessageEvent('message', { data: { zip } }));
		expect(scope.postMessage.mock.calls[0][0]).toMatchObject({
			ok: true,
			value: { name: 'Loop' }
		});
	} finally {
		vi.unstubAllGlobals();
	}
});

it('rejects archives without or with multiple GPX files, and corrupt documents', async () => {
	const scope = { postMessage: vi.fn(), onmessage: (_: MessageEvent<GpxRequest>) => {} };
	vi.stubGlobal('self', scope);
	try {
		await load(scope);
		scope.onmessage(
			new MessageEvent('message', {
				data: { zip: zipEntries(new Map([['activities/ride.fit', new Uint8Array()]])) }
			})
		);
		expect(scope.postMessage.mock.calls[0][0].error).toContain('no GPX');
		scope.onmessage(
			new MessageEvent('message', {
				data: {
					zip: zipEntries(
						new Map([
							['a.gpx', new TextEncoder().encode(GPX)],
							['b.gpx', new TextEncoder().encode(GPX)]
						])
					)
				}
			})
		);
		expect(scope.postMessage.mock.calls[1][0].error).toContain('2 GPX files');
		scope.onmessage(new MessageEvent('message', { data: { xml: '<gpx><trk/></gpx>' } }));
		expect(scope.postMessage.mock.calls[2][0].ok).toBe(false);
	} finally {
		vi.unstubAllGlobals();
	}
});
