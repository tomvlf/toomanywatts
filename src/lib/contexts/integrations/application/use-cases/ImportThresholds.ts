// SPDX-License-Identifier: Apache-2.0
/**
 * @file Brings the athlete's current threshold power and weight from Intervals.icu.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import { addDays, localDay } from '../../domain/history';
import { thresholdUpdates, type ThresholdChange } from '../../domain/thresholds';
import type {
	Clock,
	ConnectionStore,
	IntervalsGateway,
	RemoteFtpStore,
	RideInProgress,
	RideThresholds
} from '../../domain/ports';

/** How far back a weighing still counts as the athlete's current weight. */
export const WEIGHT_LOOKBACK_DAYS = 90;

/** What the threshold import did with FTP and with weight. */
export type ThresholdImport = Readonly<{ ftp: ThresholdChange; weight: ThresholdChange }>;

/**
 * Bring cycling FTP and body weight from Intervals.icu into the dated threshold history:
 * FTP as of today, weight as of the day it was weighed. Values already in effect are not
 * saved again; an entry the athlete has on that day keeps its other values. Each save goes
 * through Analysis's own threshold command, with its plausibility checks. An FTP is taken over
 * once, when it is new or changed on Intervals.icu: a value the athlete typed here later stays.
 */
export const ImportThresholds =
	(deps: {
		/** Talks to Intervals.icu. */
		gateway: IntervalsGateway;
		/** Keeps the key. */
		store: ConnectionStore;
		/** Reads and stores the thresholds on this device. */
		thresholds: RideThresholds;
		/** Remembers the last value seen there, to notice a change. */
		remoteFtp: RemoteFtpStore;
		/** The current time. */
		clock: Clock;
		/** Tells whether a ride is going on; nothing is sent then. */
		riding: RideInProgress;
	}) =>
	async (): Promise<Result<ThresholdImport>> => {
		if (deps.riding()) return err('Intervals.icu waits until the ride ends.');
		const linked = deps.store.read();
		if (!linked.ok) return linked;
		if (!linked.value) return err('Connect Intervals.icu in Settings first.');
		const now = deps.clock.now();
		const today = localDay(now);
		// Analysis dates thresholds by UTC day; never date an FTP after today's UTC day.
		const utcToday = new Date(now).toISOString().slice(0, 10);
		const ftp = await deps.gateway.rideFtp(linked.value);
		if (!ftp.ok) return ftp;
		const weight = await deps.gateway.latestWeight(
			linked.value,
			addDays(today, -WEIGHT_LOOKBACK_DAYS),
			today
		);
		if (!weight.ok) return weight;
		const latest = utcToday < today ? utcToday : today;
		const weighed = weight.value && {
			kg: weight.value.kg,
			day: weight.value.day < latest ? weight.value.day : latest
		};
		const history = await deps.thresholds.history();
		if (!history.ok) return history;
		const current = weighed ? await deps.thresholds.weightOn(weighed.day) : ok(null);
		if (!current.ok) return current;
		const { athleteId } = linked.value;
		const seen = deps.remoteFtp.read();
		if (!seen.ok) return seen;
		const watts = ftp.value === null ? null : Math.round(ftp.value);
		const known =
			watts !== null && seen.value?.athleteId === athleteId && seen.value.watts === watts;
		const plan = thresholdUpdates(
			history.value,
			current.value,
			{ ftp: known ? null : watts, weight: weighed },
			latest
		);
		for (const entry of plan.writes) {
			const saved = await deps.thresholds.record(entry);
			if (!saved.ok) return err(`Intervals.icu values were not saved: ${saved.error}`);
		}
		if (watts !== null && !known) {
			const kept = deps.remoteFtp.write({ athleteId, watts });
			if (!kept.ok) return kept;
		}
		return ok({ ftp: known ? { kind: 'unchanged', value: watts } : plan.ftp, weight: plan.weight });
	};
