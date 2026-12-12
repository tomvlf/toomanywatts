import { err, ok } from '$lib/shared-kernel/types';
import type { ChatRepository } from '../../../ai-chat/domain/ports';
import type { RecordingRepository } from '../../../analysis/domain/ports';
import type { PlanRepository } from '../../../coaching/domain/ports';
import type { RouteRepository, TrackRepository } from '../../../outdoor/domain/ports';
import { withTrainingDB } from '../db';
import { abortTransaction, storageError } from '../errors';
import { withStorageWrite } from '../write-lock';

type ReadOnlyStores =
	'ai-chat.conversations' | 'analysis.recordings' | 'outdoor.routes' | 'outdoor.tracks';
function reader<S extends ReadOnlyStores>(name: S) {
	return {
		list: () => withTrainingDB((db) => db.getAll(name)),
		get: (id: string) => withTrainingDB((db) => db.get(name, id))
	};
}

export const conversationRepository = (): ChatRepository => reader('ai-chat.conversations');
export const recordingRepository = (): RecordingRepository => reader('analysis.recordings');
export const routeRepository = (): RouteRepository => reader('outdoor.routes');
export const trackRepository = (): TrackRepository => reader('outdoor.tracks');

export function planRepository(): PlanRepository {
	return {
		async get(id) {
			try {
				return ok((await withTrainingDB((db) => db.get('coaching.plan', id))) ?? null);
			} catch (error) {
				return storageError('Reading a plan', error);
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
						const write = async () => {
							if ((await plans.getKey(plan.id)) !== undefined)
								return err(`Plan ${plan.id} already exists.`);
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
		async listAudit(planId) {
			try {
				const rows = await withTrainingDB((db) => db.getAll('coaching.audit'));
				return ok(rows.filter((entry) => entry.planId === planId));
			} catch (error) {
				return storageError('Listing plan audit entries', error);
			}
		}
	};
}
