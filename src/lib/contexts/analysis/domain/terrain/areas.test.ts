// SPDX-License-Identifier: Apache-2.0
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { areaOf } from './areas';

const folder = 'src/lib/contexts/analysis/data/climbs/';
const catalog: { name: string; checkpoints: { lat: number; lng: number }[] }[] = readdirSync(folder)
	.filter((name) => /^[a-z]{2}\.json$/.test(name))
	.flatMap((name) => JSON.parse(readFileSync(folder + name, 'utf8')));

it('gives known tops the area a rider would look in', () => {
	const at = (lat: number, lng: number) => areaOf({ lat, lng })?.name ?? null;
	expect(at(50.772, 3.891)).toBe('Flemish Ardennes'); // Muur van Geraardsbergen
	expect(at(50.858, 5.82)).toBe('Limburg'); // Cauberg
	expect(at(50.488, 5.705)).toBe('Ardennes'); // La Redoute
	expect(at(44.174, 5.279)).toBe('French Alps'); // Mont Ventoux
	expect(at(46.529, 10.453)).toBe('Lombardy and Trentino'); // Stelvio
	expect(at(42.908, 0.145)).toBe('Pyrenees'); // Tourmalet
	expect(at(50.78, 2.81)).toBe('West Flanders'); // Kemmelberg
	expect(at(51.5, 0)).toBeNull();
});

it('places all but a handful of scattered catalog climbs', () => {
	const count = new Map<string, number>();
	for (const { checkpoints } of catalog) {
		const name = areaOf(checkpoints[checkpoints.length - 1])?.name ?? 'none';
		count.set(name, (count.get(name) ?? 0) + 1);
	}
	expect(count.get('none')).toBeLessThan(5);
	expect(count.get('Ardennes')).toBeGreaterThan(300);
	expect(count.get('Limburg')).toBeGreaterThan(220);
	expect(count.size).toBe(41);
});
