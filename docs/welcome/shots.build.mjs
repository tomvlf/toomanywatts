// SPDX-License-Identifier: Apache-2.0
// Crops and compresses the photographs of shots.spec.ts into static/welcome-assets.
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

const raw = 'test-results/welcome-raw';
const out = 'static/welcome-assets';
mkdirSync(out, { recursive: true });
/** The desktop pictures leave the app's sidebar out: 240 px at 1.5 device pixels. */
const page = { left: 360, top: 0, width: 1560, height: 1200 };
/** The Time machine's picture alone, without its tabs. */
const stage = { left: 360, top: 0, width: 936, height: 1200 };
const PICTURES = [
	['home-phone', 640],
	['coach-phone', 640],
	['ride-phone', 640],
	['athlete-phone', 640],
	['climbs-phone', 640],
	['climb-phone', 640],
	['heatmap-phone', 640],
	['calendar-phone', 640],
	['library-phone', 640],
	['activity-phone', 640],
	['time-desk', 600, stage],
	['time-climbs-desk', 600, stage],
	['time-power-desk', 600, stage],
	['time-bottles-desk', 600, stage],
	['coach-desk', 1400, page],
	['heatmap-desk', 1400, page],
	['calendar-desk', 1400, page],
	['library-desk', 1400, page],
	['activity-desk', 1400, page],
	['ride-desk', 1600]
];
await Promise.all(
	PICTURES.map(async ([name, width, crop]) => {
		const picture = sharp(`${raw}/${name}.png`);
		const { size, height } = await (crop ? picture.extract(crop) : picture)
			.resize({ width })
			.webp({ quality: 84 })
			.toFile(`${out}/${name}.webp`);
		console.log(name, `${width} x ${height}`, `${Math.round(size / 1024)} KiB`);
	})
);
