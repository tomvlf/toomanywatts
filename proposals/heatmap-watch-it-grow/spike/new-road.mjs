// SPDX-License-Identifier: Apache-2.0
/** km of road never ridden before, per month: a cell grid (zoom 20, ~24 m here) kept as bitmaps. */
const N = 2 ** 20;
export function merc(lat, lng) {
	const s = Math.sin((lat * Math.PI) / 180);
	return [lng / 360 + 0.5, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
}
export function newRoad(acts, months, smooth = 60) {
	const tiles = new Map();
	const gain = new Float64Array(months);
	const labels = [];
	const has = (cx, cy) => {
		const t = tiles.get((cx >> 6) * 16384 + (cy >> 6));
		return t ? (t[((cy & 63) << 3) + ((cx & 63) >> 3)] >> (cx & 7)) & 1 : 0;
	};
	const put = (cx, cy) => {
		const k = (cx >> 6) * 16384 + (cy >> 6);
		let t = tiles.get(k);
		if (!t) tiles.set(k, (t = new Uint8Array(512)));
		t[((cy & 63) << 3) + ((cx & 63) >> 3)] |= 1 << (cx & 7);
	};
	for (const a of acts) {
		const cells = [];
		const out = [];
		const own = new Set();
		for (const s of a.segments) {
			const n = s.length / 2;
			const lab = new Uint8Array(n);
			const len = new Float32Array(n);
			const cc = new Int32Array(n * 2);
			let px = 0,
				py = 0;
			for (let i = 0; i < n; i++) {
				const [x, y] = merc(s[i * 2], s[i * 2 + 1]);
				const m = 40030229 * Math.cos((s[i * 2] * Math.PI) / 180);
				const cx = Math.floor(x * N),
					cy = Math.floor(y * N);
				cc[i * 2] = cx;
				cc[i * 2 + 1] = cy;
				lab[i] = has(cx, cy) ? 0 : 1;
				if (i) len[i] = Math.hypot(x - px, y - py) * m;
				px = x;
				py = y;
			}
			// drop stretches shorter than `smooth` metres: drift, crossings
			let from = 0;
			while (from < n) {
				let to = from,
					l = 0;
				while (to < n && lab[to] === lab[from]) {
					l += len[to];
					to++;
				}
				if (l < smooth && from > 0) {
					lab.fill(lab[from - 1], from, to);
				}
				from = to;
			}
			// out and back in one ride counts once: length only for a first own cell
			for (let i = 0; i < n; i++) {
				const k = cc[i * 2] * N + cc[i * 2 + 1];
				if (lab[i] && !own.has(k)) gain[a.month] += len[i] / 1000;
			}
			const tail = [];
			for (let i = 0; i < n; i++) {
				tail.push(cc[i * 2], cc[i * 2 + 1]);
				if (i > 12) {
					const x = tail.shift(),
						y = tail.shift();
					for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) own.add((x + u) * N + y + v);
				}
			}
			while (tail.length) {
				const x = tail.shift(),
					y = tail.shift();
				for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) own.add((x + u) * N + y + v);
			}
			cells.push(cc);
			out.push(lab);
		}
		for (const cc of cells)
			for (let i = 0; i < cc.length; i += 2)
				for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) put(cc[i] + u, cc[i + 1] + v);
		labels.push(out);
	}
	return { gain: [...gain], labels, bytes: tiles.size * 512 };
}
