// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '$lib/shared-kernel/locale';
import type { SportId } from '$lib/shared-kernel/sports';
import { describeWorkout, type Workout } from './dto';

afterEach(() => setLocale('en'));

/** The targets on screen of a workout with these steps. */
const targets = (sport: string, steps: Workout['steps']) =>
	describeWorkout({ id: 'w', name: 'Workout', sport: sport as SportId, steps } as Workout).targets;

describe('the relative targets of a workout', () => {
	it.each([
		['en', '51.6% of threshold power', '90% of threshold speed', '100 m at 95% CSS + 20s rest'],
		[
			'fr',
			'51,6 % de la puissance seuil',
			'90 % de la vitesse seuil',
			'100 m à 95 % de la CSS + 20 s de repos'
		],
		[
			'nl',
			'51,6% van drempelvermogen',
			'90% van drempelsnelheid',
			'100 m op 95% van CSS + 20 s rust'
		]
	] as const)('are whole in %s', (locale, power, speed, swim) => {
		setLocale(locale);
		expect(targets('ride', [{ minutes: 5, percent: 51.5625 }])).toEqual([power]);
		expect(targets('run', [{ minutes: 5, percent: 90 }])).toEqual([speed]);
		expect(targets('swim', [{ metres: 100, percent: 95, restSeconds: 20 }])).toEqual([swim]);
	});
});
