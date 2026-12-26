// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves a change that the athlete accepted.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { Proposal } from '../../domain/model';
import type { AiCommandDeps, RideInProgress, UndoChange } from '../../domain/ports';

/**
 * Save a suggestion because the athlete pressed the button. This is the only place an AI change
 * reaches the plan. It answers with the way back; a new plan has none. No request leaves the
 * device here, but a plan does not change under a ride either.
 */
export const AcceptProposal =
	(commands: Pick<AiCommandDeps, 'createPlan' | 'revisePlan'>, riding: RideInProgress) =>
	async (proposal: Proposal): Promise<Result<UndoChange | null>> => {
		if (riding()) return err('Finish your ride first.');
		if (proposal.kind === 'revise')
			return commands.revisePlan(proposal.command, proposal.id, proposal.model);
		const made = await commands.createPlan(proposal.command, proposal.id, proposal.model);
		return made.ok ? ok(null) : made;
	};
