// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type ID, type Result } from '$lib/shared-kernel/types';
import type { AthleteClimbRepository, ClimbRepository } from '../../../domain/ports';
import {
	athleteClimbId,
	climbGroupId,
	nameClimb,
	type AthleteNamedClimb
} from '../../../domain/terrain/athleteClimbs';

type Dependencies = Readonly<{
	climbs: Pick<ClimbRepository, 'get'>;
	athleteClimbs: AthleteClimbRepository;
	clock: ClockPort;
	/** Rerun named matching on every track, so the name reaches every ascent. */
	requeueNamed: () => Promise<Result<unknown>>;
}>;

async function readClimb(deps: Dependencies, climbId: ID) {
	try {
		return ok(await deps.climbs.get(climbId));
	} catch (error) {
		return err(`Cannot read the climb: ${String(error)}`);
	}
}

/**
 * "Name this climb": give a detected climb's group a name of the athlete's own. The
 * ascent shown becomes the path, and the named job then matches it across all tracks
 * like a catalog climb. Naming a group again only renames it.
 */
export function NameClimb(deps: Dependencies) {
	return async (climbId: ID, name: string): Promise<Result<AthleteNamedClimb>> => {
		const climb = await readClimb(deps, climbId);
		if (!climb.ok) return climb;
		if (!climb.value) return err('This climb is not on this device.');
		let existing: AthleteNamedClimb | undefined;
		try {
			existing = await deps.athleteClimbs.get(athleteClimbId(climbGroupId(climb.value)));
		} catch (error) {
			return err(`Cannot read your named climbs: ${String(error)}`);
		}
		const named = nameClimb(climb.value, name, deps.clock.now(), existing ?? null);
		if (!named.ok) return named;
		const saved = await deps.athleteClimbs.save(named.value);
		if (!saved.ok) return saved;
		const requeued = await deps.requeueNamed();
		return requeued.ok ? ok(named.value) : requeued;
	};
}

/** Forget the athlete's name for a climb's group; its matched passes go with the rerun. */
export function RemoveClimbName(deps: Omit<Dependencies, 'clock'>) {
	return async (climbId: ID): Promise<Result<void>> => {
		const climb = await readClimb(deps as Dependencies, climbId);
		if (!climb.ok) return climb;
		if (!climb.value) return err('This climb is not on this device.');
		const removed = await deps.athleteClimbs.remove(athleteClimbId(climbGroupId(climb.value)));
		if (!removed.ok) return removed;
		const requeued = await deps.requeueNamed();
		return requeued.ok ? ok(undefined) : requeued;
	};
}
