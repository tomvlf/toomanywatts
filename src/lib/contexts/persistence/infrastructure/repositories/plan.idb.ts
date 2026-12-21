// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { AuditEntry, PlanDto } from '../../../coaching/application/dto';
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
		/** Insert a new plan and its matching audit entry; duplicate IDs are generation conflicts. */
		async saveGenerated(plan, audit) {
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
		},
		/** Add a decision to an existing plan without advancing its revision. */
		recordDecision: (audit) => appendAudit(audit, 'Recording a coach decision'),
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
		async deleteAll() {
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(['coaching.plan', 'coaching.audit'], 'readwrite');
						const plans = tx.objectStore('coaching.plan');
						const audits = tx.objectStore('coaching.audit');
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

function validRevision(plan: PlanDto, expectedRevision: number): boolean {
	return plan.revision === expectedRevision || plan.revision === expectedRevision + 1;
}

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
				const write = async (): Promise<Result<boolean>> => {
					const current = await plans.get(plan.id);
					if (!current) return err(`Plan ${plan.id} does not exist.`);
					// A replay is not a conflict even when the original write advanced the revision.
					if ((await audits.getKey(audit.id)) !== undefined) return ok(false);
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
async function appendAudit(audit: AuditEntry, action: string): Promise<Result<boolean>> {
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

/** Break equal audit timestamps by ID without depending on the viewer's locale. */
function compareIds(left: string, right: string): number {
	return left < right ? -1 : left > right ? 1 : 0;
}
