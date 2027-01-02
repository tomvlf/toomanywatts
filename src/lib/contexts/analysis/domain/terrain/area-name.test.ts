// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it } from 'vitest';
import { setLocale } from '$lib/shared-kernel/locale';
import { areaName, areaOf } from './areas';

afterEach(() => setLocale('en'));

it('names an area in the active language and keeps a name that is the same everywhere', () => {
	const koppenberg = areaOf({ lat: 50.813, lng: 3.6 })!;
	const veluwe = { id: 'veluwe', name: 'Veluwe' };
	expect(areaName(koppenberg)).toBe('Flemish Ardennes');
	setLocale('nl');
	expect(areaName(koppenberg)).toBe('Vlaamse Ardennen');
	expect(areaName(veluwe)).toBe('Veluwe');
	setLocale('fr');
	expect(areaName(koppenberg)).toBe('Ardennes flamandes');
});
