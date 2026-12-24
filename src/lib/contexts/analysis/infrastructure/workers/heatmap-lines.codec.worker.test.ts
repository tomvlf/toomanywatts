// SPDX-License-Identifier: Apache-2.0
import { beforeEach, expect, it, vi } from 'vitest';
import type { Result } from '$lib/shared-kernel/types';
import { encodePolyline } from '$lib/formats/polyline';
import type { HeatmapLineIndex, HeatmapLinesRequest } from '../../domain/terrain/heatmap-lines';
import type { HeatmapMaps, HeatmapOverviewRequest } from '../../domain/terrain/heatmap-overview';

/** Fresh module state per test: the worker keeps the active line build between messages. */
async function loadWorker() {
	vi.resetModules();
	await import('./heatmap-lines.codec.worker');
}

type Replies = { postMessage: ReturnType<typeof vi.fn> };

function replies(scope: Replies) {
	return scope.postMessage.mock.calls.map(([value]) => value as Result<HeatmapLineIndex>);
}

function send(payload: HeatmapLinesRequest | HeatmapOverviewRequest) {
	(
		self as unknown as {
			onmessage: (event: MessageEvent<HeatmapLinesRequest | HeatmapOverviewRequest>) => void;
		}
	).onmessage(new MessageEvent('message', { data: payload }));
}

/** An east-west street of `n` fixes, as a stored line. */
const street = (n: number, lat = 50.85) =>
	encodePolyline(Array.from({ length: n }, (_, i) => ({ lat, lng: 4.35 + i * 0.000114 })));

beforeEach(() => {
	vi.stubGlobal('self', { postMessage: vi.fn() });
});

it('decodes streamed batches of stored lines and replies once at the end', async () => {
	await loadWorker();
	const scope = self as unknown as Replies;
	send({ kind: 'lines-begin', sport: 'ride' });
	send({ kind: 'lines-add', tracks: [[street(30), street(10, 50.86)]] });
	send({ kind: 'lines-add', tracks: [[street(20)]] });
	// Batches produce no reply; storage stays on the calling thread.
	expect(scope.postMessage).not.toHaveBeenCalled();
	send({ kind: 'lines-end' });
	const [reply] = replies(scope);
	if (!reply.ok) throw Error(reply.error);
	expect(reply.value.fixes).toBe(60);
	expect(reply.value.bands.every((band) => band.buckets.length > 0)).toBe(true);
	// The buffers move back to the page instead of being copied.
	const transfer = (scope.postMessage.mock.calls[0][1] as { transfer: ArrayBuffer[] }).transfer;
	expect(transfer.length).toBeGreaterThan(0);
});

it('skips a whole track with a corrupt line, as the track reader skips its row', async () => {
	await loadWorker();
	const scope = self as unknown as Replies;
	send({ kind: 'lines-begin', sport: 'ride' });
	send({ kind: 'lines-add', tracks: [[street(30)], [street(10), '!!!']] });
	send({ kind: 'lines-end' });
	expect(replies(scope)).toMatchObject([{ ok: true, value: { fixes: 30 } }]);
});

it('reports a rejected begin once at the end, then starts the next build clean', async () => {
	await loadWorker();
	const scope = self as unknown as Replies;
	send({ kind: 'lines-begin', sport: 'swim' });
	send({ kind: 'lines-add', tracks: [[street(5)]] });
	send({ kind: 'lines-end' });
	expect(replies(scope)).toEqual([{ ok: false, error: expect.any(String) }]);
	send({ kind: 'lines-begin', sport: 'ride' });
	send({ kind: 'lines-add', tracks: [[street(5)]] });
	send({ kind: 'lines-end' });
	expect(replies(scope)[1]).toMatchObject({ ok: true, value: { fixes: 5 } });
});

it('refuses to finish a build that never began instead of faking an empty map', async () => {
	await loadWorker();
	const scope = self as unknown as Replies;
	send({ kind: 'lines-add', tracks: [[street(5)]] });
	send({ kind: 'lines-end' });
	expect(replies(scope)).toEqual([{ ok: false, error: 'No line index build to finish.' }]);
});

const overviewReplies = () =>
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
	expect(overviewReplies()).toEqual([]);
	send({ kind: 'overview-end' });
	const [reply] = overviewReplies();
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
	send({ kind: 'overview-begin', sport: 'swim' });
	send({ kind: 'overview-end' });
	send({ kind: 'overview-begin', sport: 'ride' });
	send({ kind: 'overview-end' });
	expect(overviewReplies().map((reply) => reply.ok)).toEqual([false, false, false, true]);
});
