// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { NamedClimbLicense } from './namedCatalog';

/** One cataloged climb pass stored by track, so reruns replace it rather than append it. */
export type StoredNamedClimbAttempt = Readonly<{
	id: ID;
	trackId: ID;
	namedClimbId: ID;
	name: string;
	aliases: readonly string[];
	variant: string | null;
	country: string;
	/** Null for an athlete-named climb, which carries no third-party licence. */
	licence: NamedClimbLicense | null;
	startIdx: number;
	endIdx: number;
	distanceM: number;
	riseM: number | null;
	elapsedMs: number | null;
	coverage: number;
	/** Metres above the foot where the ride joined; 0 or absent (older rows) from the foot. */
	joinedM?: number;
}>;
