// SPDX-License-Identifier: Apache-2.0
/** @file Which little world lies on a record of the Train page, and what you do in it. */
import type { SidePose } from './sides.js';

/** The worlds: mountains, a room, a day outside, a lake and a river. */
export type ShelfWorld = 'hills' | 'room' | 'outside' | 'lake' | 'river';
/** What you do on a record. */
export type ShelfPose = Extract<SidePose, 'steady' | 'climb' | 'run' | 'row' | 'machine'>;
/** What a record starts: a workout or the road of a course, a free session indoors, or one with GPS. */
export type ShelfKind = 'workout' | 'course' | 'free' | 'outside';

/** The world of a record. */
export function shelfWorld(sport: string, kind: ShelfKind): ShelfWorld {
	if (kind === 'free') return 'room';
	if (sport === 'row') return kind === 'outside' ? 'river' : 'lake';
	return kind === 'outside' ? 'outside' : 'hills';
}

/** What you look like in that world. */
export function shelfPose(sport: string, world: ShelfWorld): ShelfPose {
	if (sport === 'row') return world === 'room' ? 'machine' : 'row';
	if (sport === 'run') return 'run';
	return world === 'hills' ? 'climb' : 'steady';
}
