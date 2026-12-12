// SPDX-License-Identifier: Apache-2.0
import { err, ok } from '$lib/shared-kernel/types';
import { getSport, sportId, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { RecordingRepository } from '../../domain/ports';
import type { Recording } from '../dto';

/**
 * Build a chronological performance management chart for one sport and load method.
 * Group by UTC day so a change in the viewer's time zone does not change the totals.
 */
function managementChart(records: Recording[]) {
	const days = new Map<number, number | null>();
	for (const record of records) {
		if (record.recordedAt == null) continue;
		const day = Math.floor(record.recordedAt / 86_400_000);
		// Undefined starts a new day; null marks an incomplete day that later scores cannot fix.
		const prior = days.get(day);
		days.set(day, prior === null || record.tss == null ? null : (prior ?? 0) + record.tss);
	}
	let ctl = 0,
		atl = 0,
		last: number | undefined;
	return Array.from(days)
		.sort(([a], [b]) => a - b)
		.map(([day, load]) => {
			// A missing day is not evidence of rest. Restart the estimate rather than decaying it.
			if (last !== undefined && day !== last + 1) ctl = atl = 0;
			last = day;
			if (load === null) {
				ctl = atl = 0;
				return { day, ctl: null, atl: null, tsb: null };
			}
			// Chronic (fitness) and acute (fatigue) estimates respond over 42 and 7 days.
			ctl += (load - ctl) / 42;
			atl += (load - atl) / 7;
			return { day, ctl, atl, tsb: ctl - atl };
		});
}

/** Return newest-first activity history and separate, comparable chart series for Progress. */
export const readProgress =
	(repo: RecordingRepository, registry?: SportRegistry) => async (id: SportId) => {
		const sport = getSport(id, registry);
		if (!sport.ok) return sport;
		try {
			const records = (await repo.list())
				.filter((r) => sportId(r.sport) === sport.value.id)
				.sort((a, b) => (b.recordedAt ?? 0) - (a.recordedAt ?? 0));
			// Simulations can be reopened but cannot contribute to training load.
			const history = records.filter((record) => !record.simulated);
			// Only the legacy power-based history has a known default method.
			const source = (r: Recording) =>
				r.loadMethod ?? (sport.value.load === 'powerTSS' ? 'powerTSS' : 'none');
			const methods = new Set(history.map(source));
			const pmc = sport.value.metrics.includes('load')
				? Array.from(methods)
						.filter((m) => m !== 'none')
						.map((method) => ({
							method,
							days: managementChart(history.filter((r) => source(r) === method))
						}))
				: [];
			return ok({ records, pmc });
		} catch (error) {
			return err(`Cannot read progress: ${String(error)}`);
		}
	};

/** Resolve a detail-page link, distinguishing a missing local activity from unreadable storage. */
export const readActivity = (repo: RecordingRepository) => async (id: string) => {
	try {
		const record = await repo.get(id);
		return record ? ok(record) : err('Activity not found.');
	} catch (error) {
		return err(`Cannot read activity: ${String(error)}`);
	}
};
