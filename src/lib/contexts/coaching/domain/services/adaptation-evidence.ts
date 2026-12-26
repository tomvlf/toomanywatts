// SPDX-License-Identifier: Apache-2.0
/**
 * @file Checks the facts about training before the coach uses them. A wrong number must never lead to a
 * wrong plan.
 */

import type { AdaptationEvidence, AdaptationRecording } from '../model';
import { addDays, dateTimestamp } from './dates';

/** What a day looks like: 2026-12-31. */
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** Whether a value is a real day. */
const isDay = (value: unknown): value is string =>
	typeof value === 'string' && DAY_PATTERN.test(value) && dateTimestamp(value) !== null;
/** Whether a value is a real moment. */
const isMoment = (value: number): boolean =>
	Number.isFinite(value) && Number.isFinite(new Date(value).getTime());
/** Allow missing observations without admitting negative, infinite or nonnumeric measurements. */
export const missingOrMeasured = (value: number | null): boolean =>
	value === null || (Number.isFinite(value) && value >= 0);

/** Reject malformed spans instead of letting an invalid measurement clear the check. */
function validHighZone({ measuredHighZone: zone, recordedAt }: AdaptationRecording): boolean {
	if (zone === undefined) return true;
	return (
		!!zone &&
		Number.isSafeInteger(zone.seconds) &&
		zone.seconds > 0 &&
		Number.isFinite(zone.firstAt) &&
		Number.isFinite(zone.lastAt) &&
		zone.firstAt >= recordedAt &&
		zone.lastAt - zone.firstAt >= (zone.seconds - 1) * 1000
	);
}

/** Zone parts cannot exceed the whole they are part of. */
function validZones({
	zoneMinutesTotal: whole,
	z1z2Minutes: easy,
	z4plusMinutes: hard,
	z5plusMinutes: hardest
}: AdaptationRecording): boolean {
	/** Whether a part is not larger than the whole; an unknown value passes. */
	const within = (part: number | null, of: number | null) =>
		part === null || of === null || part <= of;
	return whole === null || (within(easy, whole) && within(hard, whole) && within(hardest, hard));
}

/**
 * The reason evidence cannot be used, or null. Incomplete coverage or a null measurement is
 * not malformed: the check that needs it reports why it could not run.
 */
export function invalidEvidence(evidence: AdaptationEvidence, at: number): string | null {
	const { recordings, wellness, recordingsCompleteFrom: from, localDay } = evidence;
	if (
		!Array.isArray(recordings) ||
		!Array.isArray(wellness) ||
		typeof evidence.recordingsComplete !== 'boolean' ||
		typeof evidence.wellnessComplete !== 'boolean' ||
		(from !== undefined && from !== null && !Number.isFinite(from))
	)
		return 'Adaptation evidence must include recording and wellness arrays with explicit coverage.';
	for (const recording of recordings) {
		if (
			!recording ||
			typeof recording.id !== 'string' ||
			!recording.id.trim() ||
			(recording.plannedSessionId !== null &&
				(typeof recording.plannedSessionId !== 'string' || !recording.plannedSessionId.trim())) ||
			!isMoment(recording.recordedAt) ||
			recording.recordedAt > at ||
			!validHighZone(recording) ||
			![
				recording.durationMinutes,
				recording.tss,
				recording.zoneMinutesTotal,
				recording.z1z2Minutes,
				recording.z4plusMinutes,
				recording.z5plusMinutes,
				recording.sessionRpe
			].every(missingOrMeasured) ||
			(recording.sessionRpe !== null && recording.sessionRpe > 10) ||
			!validZones(recording)
		)
			return `Adaptation recording ${recording?.id} contains invalid or future measurements.`;
	}
	for (const checkIn of wellness)
		if (
			!checkIn ||
			!isMoment(checkIn.at) ||
			checkIn.at > at ||
			(checkIn.day !== undefined && !isDay(checkIn.day)) ||
			[checkIn.sleep, checkIn.fatigue, checkIn.stress, checkIn.soreness].some(
				(value) => value !== null && (!Number.isInteger(value) || value < 1 || value > 7)
			)
		)
			return 'Adaptation wellness evidence contains invalid or future measurements.';
	if (localDay !== undefined && !isDay(localDay))
		return 'Adaptation evidence needs a valid local day for the window end.';
	return invalidMorning(evidence, at);
}

/** Morning readings must be real days up to the evidence's own day, with plausible values. */
function invalidMorning({ morning, morningDay }: AdaptationEvidence, at: number): string | null {
	if (morning === undefined && morningDay === undefined) return null;
	const today = new Date(at).toISOString().slice(0, 10);
	if (!isDay(morningDay) || morningDay < addDays(today, -1) || morningDay > addDays(today, 1))
		return 'Morning evidence needs the local day it ends on, within a day of today.';
	const days = new Set<string>();
	for (const item of morning ?? []) {
		if (
			!item ||
			!isDay(item.day) ||
			item.day > morningDay ||
			days.has(item.day) ||
			(item.hrv !== null && !(Number.isFinite(item.hrv) && item.hrv > 0 && item.hrv <= 300)) ||
			(item.restingHr !== null &&
				!(Number.isFinite(item.restingHr) && item.restingHr >= 20 && item.restingHr <= 150))
		)
			return 'Morning evidence contains an invalid, repeated or future reading.';
		days.add(item.day);
	}
	return null;
}
