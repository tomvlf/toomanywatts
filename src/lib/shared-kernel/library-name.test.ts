// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { libraryName } from './library-name';

it.each([
	['Endurance steady + 3 × 30 s', 'Endurance régulière + 3 × 30 s', 'Gelijkmatige duur + 3 × 30 s'],
	['20 min test', 'Test de 20 min', 'Test van 20 min'],
	[
		'Threshold over-unders 3 × 5 min',
		'Seuil, over-unders 3 × 5 min',
		'Drempel, over-unders 3 × 5 min'
	],
	['Over-unders 3 × 5 min', 'Over-unders 3 × 5 min', 'Over-unders 3 × 5 min'],
	[
		'Anaerobic mixed, 9 efforts',
		'Anaérobie, mixte, 9 efforts',
		'Anaeroob, gemengd, 9 inspanningen'
	],
	['Mixed, 14 efforts', 'Mixte, 14 efforts', 'Gemengd, 14 inspanningen'],
	['Ladder 5-4-3 min', 'Échelle 5-4-3 min', 'Ladder 5-4-3 min'],
	['Sweet spot 3 × 12 min', 'Sweet spot 3 × 12 min', 'Sweet spot 3 × 12 min']
])('says "%s" in French and Dutch', (name, fr, nl) => {
	expect(libraryName('library:x', name, 'en')).toBe(name);
	expect(libraryName('library:x', name, 'fr')).toBe(fr);
	expect(libraryName('library:x', name, 'nl')).toBe(nl);
});

it('keeps the name of a workout the athlete made', () => {
	expect(libraryName('own-1', 'Threshold steady', 'nl')).toBe('Threshold steady');
});

it('names the starting workouts, until the athlete gives one another name', () => {
	expect(libraryName('cadence', 'Cadence ladder', 'nl')).toBe('Cadansladder');
	expect(libraryName('cadence', 'My ladder', 'nl')).toBe('My ladder');
});
