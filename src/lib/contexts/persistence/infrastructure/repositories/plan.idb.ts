// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores the training plan and the reason for every change to it.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { AuditEntry, GoalWarningAuditEntry, PlanDto } from '../../../coaching/application/dto';
import type { PlanRepository } from '../../../coaching/domain/ports';
import { withTrainingDB } from '../db';
import { abortTransaction, storageError } from '../errors';
import { withStorageWrite } from '../write-lock';

/**
 * Persist coaching plans alongside their audit trail. Plan changes and their
 * explanations share a transaction so readers never see one without the other.
 */
export function planRepository(): PlanRepository {
	return {
		/** Return null for a missing plan, reserving failed Results for storage errors. */
		async get(id) {
			try {
				return ok((await withTrainingDB((db) => db.get('coaching.plan', id))) ?? null);
			} catch (error) {
				return storageError('Reading a plan', error);
			}
		},
		/** Read the newest generated plan from the end of the time index without loading all plans. */
		async getLatest() {
			try {
				const plan = await withTrainingDB(async (db) => {
					const cursor = await db
						.transaction('coaching.plan')
						.store.index('generatedAt')
						.openCursor(null, 'prev');
					return cursor?.value ?? null;
				});
				return ok(plan);
			} catch (error) {
				return storageError('Reading the latest plan', error);
			}
		},
		/** Insert a new plan and its matching audit entry; duplicate IDs are creation conflicts. */
		saveGenerated: (plan, audit) => insertPlanAndAudit(plan, audit),
		/** Insert an imported plan and its audit entry; duplicate IDs are creation conflicts. */
		saveImported: (plan, audit) => insertPlanAndAudit(plan, audit),
		/** Add a decision to an existing plan without advancing its revision. */
		recordDecision: (audit) => appendAudit(audit, 'Recording a coach decision'),
		/** Warning results append an audit only; the plan store is never written. */
		recordGoalWarnings: (audit) => appendGoalWarnings(audit),
		/** Stores a new version of the plan together with the note of the session review. */
		recordSessionReview(audit, plan, expectedRevision) {
			if (audit.planId !== plan.id || !validRevision(plan, expectedRevision))
				return Promise.resolve(err('Session review does not match the plan revision.'));
			return saveRevision(plan, audit, expectedRevision, 'the session review');
		},
		/**
		 * Save an adaptation against the revision used to compute it. The audit may
		 * document an unchanged revision or a single step forward, never a skipped revision.
		 */
		saveAdapted(plan, audit, expectedRevision) {
			if (
				audit.planId !== plan.id ||
				audit.fromRevision !== expectedRevision ||
				audit.toRevision !== plan.revision ||
				!validRevision(plan, expectedRevision)
			)
				return Promise.resolve(err('Adaptation audit does not match the plan revision.'));
			return saveRevision(plan, audit, expectedRevision, 'adaptation');
		},
		/** Removes all plans and their notes. */
		async deleteAll() {
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(['coaching.plan', 'coaching.audit'], 'readwrite');
						const plans = tx.objectStore('coaching.plan');
						const audits = tx.objectStore('coaching.audit');
						/** Counts the plans, then removes them. */
						const write = async (): Promise<Result<number>> => {
							const deleted = await plans.count();
							await Promise.all([plans.clear(), audits.clear()]);
							return ok(deleted);
						};
						const [result] = await Promise.all([
							write().catch((error: unknown) => {
								abortTransaction(tx);
								throw error;
							}),
							tx.done
						]);
						return result;
					})
				);
			} catch (error) {
				return storageError('Resetting coaching plans', error);
			}
		},
		/** Read one plan's history in chronological order with a stable tie-breaker. */
		async listAudit(planId) {
			try {
				const entries = await withTrainingDB((db) =>
					db.getAllFromIndex('coaching.audit', 'planId', planId)
				);
				return ok(
					entries.sort((left, right) => left.at - right.at || compareIds(left.id, right.id))
				);
			} catch (error) {
				return storageError('Listing plan audit entries', error);
			}
		}
	};
}

/**
 * Insert a new plan and its matching audit entry in one transaction. Both keys are checked
 * before either insert so a conflict leaves both stores intact.
 */
async function insertPlanAndAudit(plan: PlanDto, audit: AuditEntry): Promise<Result<void>> {
	if (audit.planId !== plan.id) return err('Audit entry does not belong to the plan.');
	try {
		return await withStorageWrite(() =>
			withTrainingDB(async (db) => {
				const tx = db.transaction(['coaching.plan', 'coaching.audit'], 'readwrite');
				const plans = tx.objectStore('coaching.plan');
				const audits = tx.objectStore('coaching.audit');
				/** Check both keys before issuing either insert so a conflict leaves both stores intact. */
				const write = async (): Promise<Result<void>> => {
					if ((await plans.getKey(plan.id)) !== undefined)
						return err(`Plan ${plan.id} already exists.`);
					if ((await audits.getKey(audit.id)) !== undefined)
						return err(`Audit entry ${audit.id} already exists.`);
					await Promise.all([plans.add(plan), audits.add(audit)]);
					return ok(undefined);
				};
				// Explicitly abort thrown failures and wait for commit even if both requests succeeded.
				const [result] = await Promise.all([
					write().catch((error: unknown) => {
						abortTransaction(tx);
						throw error;
					}),
					tx.done
				]);
				return result;
			})
		);
	} catch (error) {
		return storageError('Saving a plan and its audit entry', error);
	}
}

/**
 * Whether a change follows on the version of the plan that is stored; if not, someone else changed
 * it in the meantime.
 */
function validRevision(plan: PlanDto, expectedRevision: number): boolean {
	return plan.revision === expectedRevision || plan.revision === expectedRevision + 1;
}

/**
 * Store a changed plan together with the reason for the change. Repeating the same change does
 * nothing.
 */
async function saveRevision(
	plan: PlanDto,
	audit: AuditEntry,
	expectedRevision: number,
	action: string
): Promise<Result<boolean>> {
	try {
		return await withStorageWrite(() =>
			withTrainingDB(async (db) => {
				const tx = db.transaction(['coaching.plan', 'coaching.audit'], 'readwrite');
				const plans = tx.objectStore('coaching.plan');
				const audits = tx.objectStore('coaching.audit');
				/** Writes the new version only when nobody changed the plan in the meantime. */
				const write = async (): Promise<Result<boolean>> => {
					const current = await plans.get(plan.id);
					if (!current) return err(`Plan ${plan.id} does not exist.`);
					// A replay is not a conflict even when the original write advanced the revision.
					if ((await audits.getKey(audit.id)) !== undefined) return ok(false);
					// Session 5: goal plans accept session reviews and goal adaptation
					// (plan-adapted). Legacy adaptation use cases reject goal-directed plans
					// themselves. Inspect the stored mode, not caller-supplied plan data.
					if (
						current.planningMode === 'goal-directed' &&
						audit.kind !== 'session-reviewed' &&
						audit.kind !== 'plan-adapted'
					)
						return err('Goal-directed plans do not accept legacy revision writes.');
					if (current.revision !== expectedRevision)
						return err(`Plan ${plan.id} changed before ${action} could be saved.`);
					await Promise.all([plans.put(plan), audits.add(audit)]);
					return ok(true);
				};
				const [result] = await Promise.all([
					write().catch((error: unknown) => {
						abortTransaction(tx);
						throw error;
					}),
					tx.done
				]);
				return result;
			})
		);
	} catch (error) {
		return storageError(`Saving the plan and audit for ${action}`, error);
	}
}

/**
 * Append a standalone decision only if its plan exists. Return false
 * for an already-recorded ID, distinct from a missing plan or failed transaction.
 */
async function appendAudit(
	audit: AuditEntry,
	action: string,
	validate?: (plan: PlanDto) => string | null
): Promise<Result<boolean>> {
	try {
		return await withStorageWrite(() =>
			withTrainingDB(async (db) => {
				const tx = db.transaction(['coaching.plan', 'coaching.audit'], 'readwrite');
				const plans = tx.objectStore('coaching.plan');
				const audits = tx.objectStore('coaching.audit');
				/** Check the parent and the idempotency key in the same scope as the insert. */
				const write = async (): Promise<Result<boolean>> => {
					if ((await plans.getKey(audit.planId)) === undefined)
						return err(`Plan ${audit.planId} does not exist.`);
					if ((await audits.getKey(audit.id)) !== undefined) return ok(false);
					if (validate) {
						const current = await plans.get(audit.planId);
						const invalid = current ? validate(current) : `Plan ${audit.planId} does not exist.`;
						if (invalid) return err(invalid);
					}
					await audits.add(audit);
					return ok(true);
				};
				const [result] = await Promise.all([
					write().catch((error: unknown) => {
						abortTransaction(tx);
						throw error;
					}),
					tx.done
				]);
				return result;
			})
		);
	} catch (error) {
		return storageError(action, error);
	}
}

/** Validate against the stored goal plan and revision before appending only the audit. */
function appendGoalWarnings(audit: GoalWarningAuditEntry): Promise<Result<boolean>> {
	return appendAudit(audit, 'Recording goal warnings', (current) => {
		if (current.planningMode !== 'goal-directed' || current.revision !== audit.planRevision)
			return 'Goal warnings must match the stored goal-directed plan revision.';
		if (
			audit.warnings.some(
				(warning) => warning.planId !== audit.planId || warning.planRevision !== audit.planRevision
			)
		)
			return 'Goal warnings must belong to the audited plan revision.';
		return null;
	});
}

/** Break equal audit timestamps by ID without depending on the viewer's locale. */
function compareIds(left: string, right: string): number {
	return left < right ? -1 : left > right ? 1 : 0;
}
