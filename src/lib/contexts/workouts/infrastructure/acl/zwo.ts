// SPDX-License-Identifier: Apache-2.0
import { zwoToSwf } from '$lib/formats/zwo-swf';
import { defaultSport, getSport, type SportId } from '$lib/shared-kernel/sports';
import { err, type Result } from '$lib/shared-kernel/types';
import type { Workout } from '../../domain/model';
import { swfToWorkout } from './swf';

/**
 * Translate a supported cycling file into an unsaved prescription via the canonical SWF
 * document. Both the selected sport and file must allow cycling; the caller assigns a fresh
 * local ID before saving. Free ride blocks have no target and are rejected, not guessed.
 */
export function importZwo(xml: string, sport: SportId = defaultSport): Result<Omit<Workout, 'id'>> {
	const descriptor = getSport(sport);
	if (!descriptor.ok) return descriptor;
	if (!descriptor.value.acceptsZwo) return err('ZWO import supports cycling only.');
	const converted = zwoToSwf(xml);
	if (!converted.ok) return converted;
	// Convert file units, not intensity: an FTP fraction stays relative to the athlete.
	return swfToWorkout(converted.value.workout);
}
