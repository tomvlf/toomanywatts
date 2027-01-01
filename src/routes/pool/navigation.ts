// SPDX-License-Identifier: Apache-2.0
/** @file Sends a planned session to the pool page for swimming, or the player otherwise. */

import type { ID } from '$lib/shared-kernel/types';

/** The plan fields needed to find one planned session. */
type Plan = Readonly<{
	id: ID;
	weeks: readonly Readonly<{
		sessions: readonly Readonly<{ id: ID; sport?: string; workoutId: ID }>[];
	}>[];
}>;

/** Finds the planned session and chooses the page that can open its workout. */
export function plannedSessionDestination(
	plan: Plan | null | undefined,
	planId: ID,
	plannedSessionId: ID
): Readonly<{ kind: 'pool'; workoutId: ID } | { kind: 'player' }> {
	const session =
		plan?.id === planId
			? plan.weeks.flatMap((week) => week.sessions).find(({ id }) => id === plannedSessionId)
			: undefined;
	return session?.sport === 'swim'
		? { kind: 'pool', workoutId: session.workoutId }
		: { kind: 'player' };
}
