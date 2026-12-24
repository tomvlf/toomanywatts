// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { sheetOf, sheetPlace, tilesFor } from './tile-ground';
import { zoomScale } from './viewport';

const size = { width: 390, height: 580 };

describe('the sheet of map tiles', () => {
	it.each([11, 11.4, 11.49, 11.51, 12.8])('covers the whole map at zoom %s', (zoom) => {
		const view = { x: 0.5103, y: 0.3341, scale: zoomScale(zoom) };
		const tiles = tilesFor(view, size, 19);
		const sheet = sheetOf(tiles)!;
		expect(sheet.z).toBe(Math.round(zoom));
		expect(tiles).toHaveLength(sheet.columns * sheet.rows);
		const at = sheetPlace(sheet, view, size);
		expect(at.x).toBeLessThanOrEqual(0);
		expect(at.y).toBeLessThanOrEqual(0);
		expect(at.x + sheet.columns * 256 * at.scale).toBeGreaterThanOrEqual(size.width);
		expect(at.y + sheet.rows * 256 * at.scale).toBeGreaterThanOrEqual(size.height);
	});

	it('puts a corner of a tile where that place on the world is', () => {
		const sheet = { z: 1, x: 1, y: 0, columns: 1, rows: 2 };
		// The corner is the middle of the world, and so is the middle of the map.
		expect(sheetPlace(sheet, { x: 0.5, y: 0.5, scale: 1024 }, size)).toEqual({
			x: 195,
			y: 290 - 512,
			scale: 2
		});
	});

	it('has nothing without tiles', () => {
		expect(sheetOf([])).toBeNull();
	});
});
