// SPDX-License-Identifier: Apache-2.0
import type { Page } from '@playwright/test';

/** A GPX of points 100 m apart going north; without `up` the file has no heights at all. */
export function gpx(name: string, km: number, up?: (km: number) => number) {
	const points = Array.from({ length: km * 10 + 1 }, (_, i) => {
		const ele = up ? `<ele>${up(i / 10).toFixed(1)}</ele>` : '';
		return `<trkpt lat="${(50.5 + i * 0.00089932).toFixed(6)}" lon="2.81">${ele}</trkpt>`;
	});
	return `<?xml version="1.0"?><gpx version="1.1" creator="e2e"><trk><name>${name}</name><trkseg>${points.join('')}</trkseg></trk></gpx>`;
}
/** Flat for 10 km, then 300 m up in 10 km. */
export const HILLY = gpx('Kemmel loop', 20, (km) => 20 + Math.max(0, km - 10) * 30);

/** Add a GPX file, on the Routes page or in the coach's list of routes. */
export const addGpx = (page: Page, text: string) =>
	page.getByLabel('Add GPX').setInputFiles({
		name: 'route.gpx',
		mimeType: 'application/gpx+xml',
		buffer: Buffer.from(text)
	});
