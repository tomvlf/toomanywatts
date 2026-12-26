// SPDX-License-Identifier: Apache-2.0
/**
 * @file What is saved about one ride over a known climb.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { NamedClimbLicense } from './namedCatalog';

/** One cataloged climb pass stored by track, so reruns replace it rather than append it. */
export type StoredNamedClimbAttempt = Readonly<{
	/** The unique name of this ride over the climb. */
	id: ID;
	/** The GPS track. */
	trackId: ID;
	/** The climb. */
	namedClimbId: ID;
	/** The name of the climb. */
	name: string;
	/** Other names for the same climb. */
	aliases: readonly string[];
	/** Which side of the climb it is; null when there is one side. */
	variant: string | null;
	/** The country. */
	country: string;
	/** Null for an athlete-named climb, which carries no third-party licence. */
	licence: NamedClimbLicense | null;
	/** The first point of the climb on the track. */
	startIdx: number;
	/** The last point of the climb on the track. */
	endIdx: number;
	/** The distance ridden, in metres. */
	distanceM: number;
	/** Metres climbed; null when unknown. */
	riseM: number | null;
	/** How long it took, in milliseconds; null when unknown. */
	elapsedMs: number | null;
	/** Which part of the climb was ridden, from 0 to 1. */
	coverage: number;
	/** Metres above the foot where the ride joined; 0 or absent (older rows) from the foot. */
	joinedM?: number;
}>;
