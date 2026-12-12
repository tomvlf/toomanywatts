// SPDX-License-Identifier: Apache-2.0
import { parseZwo } from '$lib/formats';
import { defaultSport, getSport, type SportId } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { Workout } from '../../domain/model';

/**
 * Translate a supported cycling file into an unsaved prescription. Both the selected sport
 * and file must allow cycling; the caller assigns a fresh local ID before saving.
 */
export function importZwo(xml: string, sport: SportId = defaultSport): Result<Omit<Workout, 'id'>> {
	const descriptor = getSport(sport);
	if (!descriptor.ok) return descriptor;
	if (!descriptor.value.acceptsZwo) return err('ZWO import supports cycling only.');
	const parsed = parseZwo(xml);
	if (!parsed.ok) return parsed;
	return ok({
		name: parsed.value.name,
		sport: descriptor.value.id,
		// Convert file units, not intensity: an FTP fraction stays relative to the athlete.
		steps: parsed.value.blocks.map(({ seconds, fraction }) => ({
			minutes: seconds / 60,
			percent: Number((fraction * 100).toPrecision(15))
		}))
	});
}
