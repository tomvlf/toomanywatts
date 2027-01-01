// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { memoryTrackRepository } from '../../domain/memory';
import { ListTracks } from './ListTracks';
import { GetTrack } from './GetTrack';

const track = { id: 'track', sport: 'ride', startedAt: 0, status: 'saved' as const, segments: [] };

it('lists the stored tracks and looks one up without inventing records', async () => {
	const tracks = memoryTrackRepository([track]);
	expect(await ListTracks(tracks)()).toEqual([track]);
	expect(await GetTrack(tracks)('track')).toEqual(track);
	expect(await GetTrack(tracks)('absent')).toBeUndefined();
});
