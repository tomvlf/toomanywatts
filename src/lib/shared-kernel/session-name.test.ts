// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { sessionTitle, sessionWords } from './session-name';

it('puts the effort where each language puts it', () => {
	expect(sessionTitle('hard', 'ride', 'Ride', 'en')).toBe('Hard ride');
	expect(sessionTitle('hard', 'ride', 'Vélo', 'fr')).toBe('Sortie difficile');
	expect(sessionTitle('hard', 'ride', 'Fietsrit', 'nl')).toBe('Zware rit');
	expect(sessionWords('long', 'swim', 'Natation', 'fr')).toBe('séance de natation longue');
});

it('names a sport without its own noun by its label', () => {
	expect(sessionTitle('easy', 'ski', 'Ski', 'nl')).toBe('Makkelijke ski');
});
