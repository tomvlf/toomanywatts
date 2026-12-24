// SPDX-License-Identifier: Apache-2.0
import { epochToCalendarDay, validateTimeZone } from '$lib/shared-kernel/calendar-core';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { Plan } from '../model';

/**
 * The calendar day a plan calls today. Goal plans store the athlete's local days
 * (dateFrame 'local'); other plans use UTC day labels. A plan restored from an older
 * backup can carry a blank or invalid timezone, which is an error, never a guessed day.
 */
export function planDay(plan: Pick<Plan, 'dateFrame' | 'timeZone'>, at: number): Result<string> {
	if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
		return err('clock must supply a valid timestamp.');
	if (plan.dateFrame !== 'local') return ok(new Date(at).toISOString().slice(0, 10));
	const zone = validateTimeZone(plan.timeZone ?? 'UTC');
	return zone.ok ? ok(epochToCalendarDay(at, zone.timeZone)) : err(zone.error);
}
