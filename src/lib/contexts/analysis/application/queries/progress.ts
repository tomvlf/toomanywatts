import { err, ok } from '$lib/shared-kernel/types';
import { getSport, sportId, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { RecordingRepository } from '../../domain/ports';
import type { Recording } from '../dto';

function managementChart(records: Recording[]) {
	const days = new Map<number, number | null>();
	for (const record of records) {
		if (record.recordedAt == null) continue;
		const day = Math.floor(record.recordedAt / 86_400_000);
		const prior = days.get(day);
		days.set(day, prior === null || record.tss == null ? null : (prior ?? 0) + record.tss);
	}
	let ctl = 0,
		atl = 0,
		last: number | undefined;
	return Array.from(days)
		.sort(([a], [b]) => a - b)
		.map(([day, load]) => {
			if (last !== undefined && day !== last + 1) ctl = atl = 0;
			last = day;
			if (load === null) {
				ctl = atl = 0;
				return { day, ctl: null, atl: null, tsb: null };
			}
			ctl += (load - ctl) / 42;
			atl += (load - atl) / 7;
			return { day, ctl, atl, tsb: ctl - atl };
		});
}

export const readProgress =
	(repo: RecordingRepository, registry?: SportRegistry) => async (id: SportId) => {
		const sport = getSport(id, registry);
		if (!sport.ok) return sport;
		try {
			const records = (await repo.list())
				.filter((r) => sportId(r.sport) === sport.value.id)
				.sort((a, b) => (b.recordedAt ?? 0) - (a.recordedAt ?? 0));
			const history = records.filter((record) => !record.simulated);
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

export const readActivity = (repo: RecordingRepository) => async (id: string) => {
	try {
		const record = await repo.get(id);
		return record ? ok(record) : err('Activity not found.');
	} catch (error) {
		return err(`Cannot read activity: ${String(error)}`);
	}
};
