// SPDX-License-Identifier: Apache-2.0
/**
 * What lies under the lines of "Watch it grow": OpenStreetMap tiles darkened to the page's
 * night colours, or a neutral land pattern when there are no tiles (off, offline, failed).
 * ?map=osm asks tile.openstreetmap.org, which wants a Referer: serve the folder over http.
 * ?map=off and ?map=failed show what the app has without tiles: no place names either.
 */
globalThis.groundUnder = (tones, redraw) => {
	const mode = new URLSearchParams(location.search).get('map');
	const SIZE = 512;
	/** Seamless patches of land: jittered cells, each one flat tone. No lines, no water. */
	const pattern = (() => {
		let seed = 11;
		const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
		const N = 11;
		const cells = [];
		for (let i = 0; i < N; i++)
			for (let j = 0; j < N; j++)
				cells.push([
					((i + 0.1 + rnd() * 0.8) * SIZE) / N,
					((j + 0.1 + rnd() * 0.8) * SIZE) / N,
					Math.floor(rnd() * tones.length)
				]);
		const canvas = new OffscreenCanvas(SIZE, SIZE);
		const pen = canvas.getContext('2d');
		const image = pen.createImageData(SIZE, SIZE);
		const rgb = tones.map((t) => [1, 3, 5].map((k) => parseInt(t.slice(k, k + 2), 16)));
		for (let y = 0; y < SIZE; y++)
			for (let x = 0; x < SIZE; x++) {
				let best = 1e9;
				let tone = 0;
				for (const [cx, cy, t] of cells) {
					let dx = Math.abs(x - cx);
					let dy = Math.abs(y - cy);
					dx = Math.min(dx, SIZE - dx);
					dy = Math.min(dy, SIZE - dy);
					const d = dx * dx + dy * dy;
					if (d < best) [best, tone] = [d, t];
				}
				image.data.set([...rgb[tone], 255], (y * SIZE + x) * 4);
			}
		pen.putImageData(image, 0, 0);
		return canvas;
	})();
	const tiles = new Map();
	const state = { mode, failed: mode === 'failed' };
	const tile = (z, x, y) => {
		const key = `${z}/${x}/${y}`;
		if (!tiles.has(key)) {
			const image = new Image();
			tiles.set(key, image);
			image.crossOrigin = 'anonymous';
			image.referrerPolicy = 'origin';
			image.onload = () => {
				image.ready = true;
				redraw();
			};
			image.onerror = () => {
				state.failed = true;
				redraw();
			};
			image.src = `https://tile.openstreetmap.org/${key}.png`;
		}
		return tiles.get(key);
	};
	const layer = new OffscreenCanvas(1, 1);
	state.paint = (pen, map) => {
		// The pattern sticks to the ground: it moves and grows with the map.
		const step = 2 ** Math.floor(Math.log2(map.k / 700));
		const scale = map.k / step / SIZE;
		const left = map.w / 2 - map.x * map.k;
		const top = map.h / 2 - map.y * map.k;
		const span = SIZE * scale;
		const fill = pen.createPattern(pattern, 'repeat');
		pen.save();
		pen.translate(left % span, top % span);
		pen.scale(scale, scale);
		pen.fillStyle = fill;
		pen.fillRect(-SIZE, -SIZE, map.w / scale + 2 * SIZE, map.h / scale + 2 * SIZE);
		pen.restore();
		if (mode !== 'osm') return;
		const dpr = map.canvas.width / map.w;
		[layer.width, layer.height] = [map.canvas.width, map.canvas.height];
		const ink = layer.getContext('2d');
		const z = Math.max(0, Math.min(19, Math.round(Math.log2(map.k / 256))));
		const size = map.k / 2 ** z;
		for (let x = Math.floor(-left / size); x * size + left < map.w; x++)
			for (let y = Math.floor(-top / size); y * size + top < map.h; y++) {
				const image = tile(z, x, y);
				if (!image.ready) continue;
				const [a, b, c, d] = [x, y, x + 1, y + 1].map((v, i) =>
					Math.round((v * size + (i % 2 ? top : left)) * dpr)
				);
				ink.drawImage(image, a, b, c - a, d - b);
			}
		// Night: turn light into dark, take the colours out, tint, then calm it down.
		const wash = (how, colour) => {
			ink.globalCompositeOperation = how;
			ink.fillStyle = colour;
			ink.fillRect(0, 0, layer.width, layer.height);
		};
		const holes = tiles.size && [...tiles.values()].some((t) => !t.ready);
		const copy = holes ? layer.transferToImageBitmap?.() : null;
		if (copy) ink.drawImage(copy, 0, 0);
		wash('difference', '#ffffff');
		wash('saturation', '#808080');
		wash('color-dodge', '#5c5c5c');
		wash('multiply', '#a893c4');
		wash('screen', '#20122f');
		if (copy) {
			ink.globalCompositeOperation = 'destination-in';
			ink.drawImage(copy, 0, 0);
		}
		ink.globalCompositeOperation = 'source-over';
		pen.drawImage(layer, 0, 0, map.w, map.h);
	};
	return state;
};
