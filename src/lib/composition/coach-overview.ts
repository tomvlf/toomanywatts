// SPDX-License-Identifier: Apache-2.0
import type { PlanRepository } from '../contexts/coaching/domain/ports';
import type { ClockPort, Result } from '../shared-kernel/types';

/**
 * Today's plan decision is read by several parts of one page at once, so a successful read
 * is shared for `ttlMs`. Returns that reader, and the plan repository every writer must use:
 * a write through it drops the shared copy, so a page never shows the plan from before the
 * change it just made. A failed read is never kept. The reader itself uses the plain
 * repository, because showing the decision records it and that must not drop the copy.
 */
export function sharedOverview<T>(
	repo: PlanRepository,
	load: (repo: PlanRepository) => Promise<Result<T>>,
	clock: ClockPort,
	ttlMs: number
): { plans: PlanRepository; overview: () => Promise<Result<T>> } {
	let shared: { read: Promise<Result<T>>; until: number } | null = null;

	function overview() {
		if (shared && clock.now() < shared.until) return shared.read;
		const entry = { read: load(repo), until: Infinity };
		shared = entry;
		const drop = () => {
			if (shared === entry) shared = null;
		};
		void entry.read.then((result) => {
			if (result.ok) entry.until = clock.now() + ttlMs;
			else drop();
		}, drop);
		return entry.read;
	}

	/** Drop the copy whether or not the write succeeded: a failed one may still have landed. */
	async function writing<R>(write: Promise<R>): Promise<R> {
		try {
			return await write;
		} finally {
			shared = null;
		}
	}

	return {
		overview,
		plans: {
			get: (id) => repo.get(id),
			getLatest: () => repo.getLatest(),
			listAudit: (id) => repo.listAudit(id),
			saveGenerated: (...args) => writing(repo.saveGenerated(...args)),
			recordDecision: (...args) => writing(repo.recordDecision(...args)),
			recordGoalWarnings: (...args) => writing(repo.recordGoalWarnings(...args)),
			recordSessionReview: (...args) => writing(repo.recordSessionReview(...args)),
			saveAdapted: (...args) => writing(repo.saveAdapted(...args)),
			deleteAll: () => writing(repo.deleteAll())
		}
	};
}
