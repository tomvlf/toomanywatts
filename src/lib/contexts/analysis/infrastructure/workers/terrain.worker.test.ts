// SPDX-License-Identifier: Apache-2.0
import { beforeEach, expect, it, vi } from 'vitest';
import type { Result } from '$lib/shared-kernel/types';
import type { AnalyzeRequest, KnownSegmentSync } from '../../domain/terrain/analyze';
import type { KnownClimbSync } from '../../domain/terrain/climbGroups';
import { rampElevation, trackAlongLatitude } from '../../domain/terrain/__fixtures__/tracks';

/** Fresh module state per test: the worker keeps synced segments and climbs between messages. */
async function loadWorker() {
	vi.resetModules();
	await import('./terrain.worker');
}

type Replies = { postMessage: ReturnType<typeof vi.fn> };

function replies(scope: Replies) {
	return scope.postMessage.mock.calls.map(([value]) => value as Result<unknown>);
}

beforeEach(() => {
	vi.stubGlobal('self', { postMessage: vi.fn() });
});

it('answers analyze requests with the terrain result, never storage', async () => {
	await loadWorker();
	const scope = self as unknown as Replies;
	(
		self as unknown as {
			onmessage: (event: MessageEvent<AnalyzeRequest>) => void;
		}
	).onmessage(new MessageEvent('message', { data: { kind: 'analyze', points: [], known: [] } }));
	expect(replies(scope)).toEqual([
		{
			ok: true,
			value: { climbs: [], spans: [], matches: [], climbGroups: [], climbGroupMerges: [] }
		}
	]);
});

it('matches against the segments synced earlier when a request brings none', async () => {
	await loadWorker();
	const scope = self as unknown as Replies;
	const post = (data: AnalyzeRequest | KnownSegmentSync) =>
		(
			self as unknown as {
				onmessage: (event: MessageEvent<AnalyzeRequest | KnownSegmentSync>) => void;
			}
		).onmessage(new MessageEvent('message', { data }));
	const path = Array.from({ length: 60 }, (_, i) => ({ lat: 51, lng: 4 + i * 0.0001 }));
	const points = path.map((p, i) => ({ ...p, at: i * 1000, elevation: null }));
	post({ kind: 'known-sync', add: [{ id: 'seg-1', points: path }], remove: [] });
	// A sync is silent; only the analysis answers.
	expect(scope.postMessage).not.toHaveBeenCalled();
	post({ kind: 'analyze', points });
	post({ kind: 'known-sync', add: [], remove: ['seg-1'] });
	post({ kind: 'analyze', points });
	// A request's own list still wins over the synced set.
	post({ kind: 'analyze', points, known: [{ id: 'own', points: path }] });
	const matched = scope.postMessage.mock.calls.map(
		([reply]) =>
			(reply as Result<{ matches: { id: string }[] }>).ok &&
			(reply as { value: { matches: { id: string }[] } }).value.matches.map((m) => m.id)
	);
	expect(matched).toEqual([['seg-1'], [], ['own']]);
});

it('groups a ride’s climbs against the climbs synced earlier, skipping its own track', async () => {
	await loadWorker();
	const scope = self as unknown as Replies;
	const post = (data: AnalyzeRequest | KnownClimbSync) =>
		(
			self as unknown as {
				onmessage: (event: MessageEvent<AnalyzeRequest | KnownClimbSync>) => void;
			}
		).onmessage(new MessageEvent('message', { data }));
	const terrain = trackAlongLatitude({
		spacingM: 10,
		count: 200,
		lat: 51,
		elevation: rampElevation({ leadInM: 300, climbM: 1_500, gradePercent: 6 })
	});
	const points = terrain.map((p, i) => ({ ...p, at: i * 1000 }));
	const polyline = terrain.slice(30, 181).map(({ lat, lng }) => ({ lat, lng }));
	post({
		kind: 'climb-sync',
		add: [{ id: 'old', trackId: 'earlier', groupId: 'g', gain: 40, polyline }],
		remove: []
	});
	expect(scope.postMessage).not.toHaveBeenCalled();
	post({ kind: 'analyze', points, trackId: 'new' });
	post({ kind: 'analyze', points, trackId: 'earlier' });
	const groups = scope.postMessage.mock.calls.map(
		([reply]) => (reply as { value: { climbGroups: unknown[] } }).value.climbGroups
	);
	expect(groups).toEqual([[{ group: 'g' }], [null]]);
});
