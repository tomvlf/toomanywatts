// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lets the athlete give a climb a name, or take it away.
 */

import { err, ok, type ClockPort, type ID, type Result } from '$lib/shared-kernel/types';
import type {
	AthleteClimbRepository,
	ClimbRepository,
	NamedClimbAttemptRepository
} from '../../../domain/ports';
import {
	athleteClimbId,
	isAthleteClimbId,
	nameClimb,
	type AthleteNamedClimb
} from '../../../domain/terrain/athleteClimbs';
import { climbGroupId, type StoredClimb } from '../../../domain/terrain/rows';
import { namedFor } from '../../queries/climbs';

/** What these actions need from the outside. */
type Dependencies = Readonly<{
	/** Where the climbs are kept. */
	climbs: Pick<ClimbRepository, 'get'>;
	/** Where the athlete's names are kept. */
	athleteClimbs: AthleteClimbRepository;
	/** Named passes, to find a name given before its group got another ID. */
	namedAttempts?: Pick<NamedClimbAttemptRepository, 'list'>;
	/** The current time. */
	clock: ClockPort;
	/** Rerun named matching on every track, so the name reaches every ascent. */
	requeueNamed: () => Promise<Result<unknown>>;
}>;

/** Reads one climb; a failure becomes a message. */
async function readClimb(deps: Dependencies, climbId: ID) {
	try {
		return ok(await deps.climbs.get(climbId));
	} catch (error) {
		return err(`Cannot read the climb: ${String(error)}`);
	}
}

/**
 * The athlete's name this climb shows. A merge or a rebuild can give the group another ID;
 * the name then still reaches the climb through its matched pass, so look there next.
 */
async function currentName(
	deps: Pick<Dependencies, 'athleteClimbs' | 'namedAttempts'>,
	climb: StoredClimb
): Promise<AthleteNamedClimb | undefined> {
	const own = await deps.athleteClimbs.get(athleteClimbId(climbGroupId(climb)));
	if (own || !deps.namedAttempts) return own;
	const passes = (await deps.namedAttempts.list()).filter((attempt) =>
		isAthleteClimbId(attempt.namedClimbId)
	);
	const pass = namedFor(climb, passes);
	return pass ? deps.athleteClimbs.get(pass.namedClimbId) : undefined;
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
			existing = await currentName(deps, climb.value);
		} catch (error) {
			return err(`Cannot read your named climbs: ${String(error)}`);
		}
		const named = nameClimb(climb.value, name, deps.clock.now(), existing ?? null);
		if (!named.ok) return named;
		const saved = await deps.athleteClimbs.save(named.value);
		if (!saved.ok) return saved;
		const requeued = await deps.requeueNamed();
		return requeued.ok
			? ok(named.value)
			: err(`The name is saved, but not yet on every ride: ${requeued.error}`);
	};
}

/** Forget the athlete's name for a climb's group; its matched passes go with the rerun. */
export function RemoveClimbName(deps: Omit<Dependencies, 'clock'>) {
	return async (climbId: ID): Promise<Result<void>> => {
		const climb = await readClimb(deps as Dependencies, climbId);
		if (!climb.ok) return climb;
		if (!climb.value) return err('This climb is not on this device.');
		let existing: AthleteNamedClimb | undefined;
		try {
			existing = await currentName(deps, climb.value);
		} catch (error) {
			return err(`Cannot read your named climbs: ${String(error)}`);
		}
		const removed = await deps.athleteClimbs.remove(
			existing?.id ?? athleteClimbId(climbGroupId(climb.value))
		);
		if (!removed.ok) return removed;
		const requeued = await deps.requeueNamed();
		return requeued.ok
			? ok(undefined)
			: err(`The name is gone, but not yet from every ride: ${requeued.error}`);
	};
}
