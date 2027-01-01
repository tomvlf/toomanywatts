// SPDX-License-Identifier: Apache-2.0
import { beforeEach, expect, it, vi } from 'vitest';
import type { Result } from '$lib/shared-kernel/types';
import { encodePolyline } from '$lib/formats/polyline';
import type { HeatmapMaps, HeatmapOverviewRequest } from '../../domain/terrain/heatmap-overview';

/** Fresh module state per test: the worker keeps the active build between messages. */
async function loadWorker() {
	vi.resetModules();
	await import('./heatmap-overview.codec.worker');
}

type Replies = { postMessage: ReturnType<typeof vi.fn> };

function send(payload: HeatmapOverviewRequest) {
	(
		self as unknown as {
			onmessage: (event: MessageEvent<HeatmapOverviewRequest>) => void;
		}
	).onmessage(new MessageEvent('message', { data: payload }));
}

/** An east-west street of `n` fixes, as a stored line. */
const street = (n: number, lat = 50.85) =>
	encodePolyline(Array.from({ length: n }, (_, i) => ({ lat, lng: 4.35 + i * 0.000114 })));

beforeEach(() => {
	vi.stubGlobal('self', { postMessage: vi.fn() });
});

const replies = () =>
	(self as unknown as Replies).postMessage.mock.calls.map(
		([value]) => value as Result<HeatmapMaps>
	);

it('builds an overview from dated tracks and skips a track with a corrupt line whole', async () => {
	await loadWorker();
	send({ kind: 'overview-begin', sport: 'ride' });
	send({ kind: 'overview-add', tracks: [{ month: 24_288, segments: [street(200)] }] });
	send({
		kind: 'overview-add',
		tracks: [
			{ month: 24_289, segments: [street(100, 50.9), '!!!'] },
			{ month: 24_290, segments: [street(200), street(100, 50.95)] }
		]
	});
	expect(replies()).toEqual([]);
	send({ kind: 'overview-end' });
	const [reply] = replies();
	if (!reply.ok) throw Error(reply.error);
	const { overview, details } = reply.value;
	expect(overview).toMatchObject({ firstMonth: 24_288, months: 3 });
	expect([...overview.fresh]).toEqual([1, 0, 1]);
	expect(details.map(({ piece }) => piece)).toEqual([...overview.pieces]);
	const transfer = (
		(self as unknown as Replies).postMessage.mock.calls[0][1] as { transfer: ArrayBuffer[] }
	).transfer;
	expect(transfer).toHaveLength(6 + details.length * 4);
});

it('reports a refused overview once at the end, then starts clean', async () => {
	await loadWorker();
	const one = (month: number) => ({ month, segments: [street(200)] });
	send({ kind: 'overview-begin', sport: 'ride' });
	send({ kind: 'overview-add', tracks: [one(24_290), one(24_288), one(24_291)] });
	send({ kind: 'overview-add', tracks: [one(24_292)] });
	send({ kind: 'overview-end' });
	send({ kind: 'overview-end' });
	send({ kind: 'overview-begin', sport: 'curling' });
	send({ kind: 'overview-end' });
	send({ kind: 'overview-begin', sport: 'ride' });
	send({ kind: 'overview-end' });
	expect(replies().map((reply) => reply.ok)).toEqual([false, false, false, true]);
	// A build that never began is not an empty map.
	expect(replies()[1]).toEqual({
		ok: false,
		error: 'No heatmap overview build to finish.'
	});
});
