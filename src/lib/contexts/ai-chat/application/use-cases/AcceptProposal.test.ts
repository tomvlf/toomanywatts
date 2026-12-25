// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { Proposal } from '../../domain/model';
import { AcceptProposal } from './AcceptProposal';

const revise: Proposal = {
	kind: 'revise',
	id: 'call-1',
	model: 'm',
	command: { planId: 'p', expectedRevision: 1, changes: [], reason: 'r' }
};
const create: Proposal = {
	kind: 'create',
	id: 'call-2',
	model: 'm',
	command: {
		planningMode: 'legacy',
		goal: { name: 'G', date: '2027-05-01', priority: 'B' },
		startDate: '2027-01-01',
		availability: [],
		periodization: 'linear',
		reason: 'r'
	}
};

const commands = () => {
	const undo = async () => ok(undefined);
	return {
		undo,
		createPlan: vi.fn(async () => ok('plan')),
		revisePlan: vi.fn(async () => ok(undo))
	};
};

it('saves with the tool call and model for the audit, and gives the way back', async () => {
	const deps = commands();
	const accept = AcceptProposal(deps, () => false);
	expect(await accept(revise)).toEqual(ok(deps.undo));
	expect(deps.revisePlan).toHaveBeenCalledWith(revise.command, 'call-1', 'm');
	expect(await accept(create)).toEqual(ok(null));
	expect(deps.createPlan).toHaveBeenCalledWith(create.command, 'call-2', 'm');
});

it('passes a refusal on, and changes nothing during a ride', async () => {
	const deps = { ...commands(), createPlan: vi.fn(async () => err('No.')) };
	expect(await AcceptProposal(deps, () => false)(create)).toEqual(err('No.'));
	expect(await AcceptProposal(deps, () => true)(revise)).toEqual(err('Finish your ride first.'));
	expect(deps.revisePlan).not.toHaveBeenCalled();
});
