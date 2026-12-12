import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { AuditEntry } from '../../../coaching/application/dto';
import type { PlanRepository } from '../../../coaching/domain/ports';
import { withTrainingDB } from '../db';
import { abortTransaction, storageError } from '../errors';
import { withStorageWrite } from '../write-lock';

export function planRepository(): PlanRepository {
	return {
		async get(id) {
			try {
				return ok((await withTrainingDB((db) => db.get('coaching.plan', id))) ?? null);
			} catch (error) {
				return storageError('Reading a plan', error);
			}
		},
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
		async saveGenerated(plan, audit) {
			if (audit.planId !== plan.id) return err('Audit entry does not belong to the plan.');
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(['coaching.plan', 'coaching.audit'], 'readwrite');
						const plans = tx.objectStore('coaching.plan');
						const audits = tx.objectStore('coaching.audit');
						const write = async (): Promise<Result<void>> => {
							if ((await plans.getKey(plan.id)) !== undefined)
								return err(`Plan ${plan.id} already exists.`);
							if ((await audits.getKey(audit.id)) !== undefined)
								return err(`Audit entry ${audit.id} already exists.`);
							await Promise.all([plans.add(plan), audits.add(audit)]);
							return ok(undefined);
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
				return storageError('Saving a plan and its audit entry', error);
			}
		},
		recordDecision: (audit) => appendAudit(audit, 'Recording a coach decision'),
		recordSessionReview: (audit) => appendAudit(audit, 'Recording a session review'),
		async saveAdapted(plan, audit, expectedRevision) {
			if (
				audit.planId !== plan.id ||
				audit.fromRevision !== expectedRevision ||
				audit.toRevision !== plan.revision ||
				(plan.revision !== expectedRevision && plan.revision !== expectedRevision + 1)
			)
				return err('Adaptation audit does not match the plan revision.');
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(['coaching.plan', 'coaching.audit'], 'readwrite');
						const plans = tx.objectStore('coaching.plan');
						const audits = tx.objectStore('coaching.audit');
						const write = async (): Promise<Result<boolean>> => {
							const current = await plans.get(plan.id);
							if (!current) return err(`Plan ${plan.id} does not exist.`);
							if ((await audits.getKey(audit.id)) !== undefined) return ok(false);
							if (current.revision !== expectedRevision)
								return err(`Plan ${plan.id} changed before adaptation could be saved.`);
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
				return storageError('Saving an adapted plan and its audit entry', error);
			}
		},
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

async function appendAudit(audit: AuditEntry, action: string): Promise<Result<boolean>> {
	try {
		return await withStorageWrite(() =>
			withTrainingDB(async (db) => {
				const tx = db.transaction(['coaching.plan', 'coaching.audit'], 'readwrite');
				const plans = tx.objectStore('coaching.plan');
				const audits = tx.objectStore('coaching.audit');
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

function compareIds(left: string, right: string): number {
	return left < right ? -1 : left > right ? 1 : 0;
}
