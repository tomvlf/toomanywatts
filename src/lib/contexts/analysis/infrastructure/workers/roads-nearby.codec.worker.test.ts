// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { encodePolyline } from '$lib/formats/polyline';
import { mercator } from '../../domain/terrain/mercator';
import { spotAt, type RoadsMessage } from '../../domain/terrain/roads-nearby';

it('decodes the tracks it is given and names those on the road, corrupt ones left out', async () => {
	const postMessage = vi.fn();
	vi.stubGlobal('self', { postMessage });
	await import('./roads-nearby.codec.worker');
	const send = (data: RoadsMessage) =>
		(self as unknown as { onmessage(event: { data: RoadsMessage }): void }).onmessage({ data });
	const line = encodePolyline([
		{ lat: 50.8, lng: 3.6 },
		{ lat: 50.82, lng: 3.6 }
	]);
	send({
		kind: 'roads-add',
		tracks: [
			{ id: 'a', sport: 'ride', segments: [line] },
			{ id: 'broken', sport: 'ride', segments: [line, '!!!'] }
		]
	});
	expect(postMessage).not.toHaveBeenCalled();
	send({ kind: 'roads-near', sport: 'ride', spot: spotAt(...mercator(50.81, 3.6), 0) });
	expect(postMessage.mock.calls).toEqual([[{ ok: true, value: [{ id: 'a', sport: 'ride' }] }]]);
});
