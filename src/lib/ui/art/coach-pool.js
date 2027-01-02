// SPDX-License-Identifier: Apache-2.0
// The outdoor pool: straight lanes between ropes, tiles and light on the bottom, a paved deck with
// parasols and a lawn around it. The camera hangs above the middle lane, so every long line runs to
// one point on the horizon and can be drawn from its far end to its near end.
import { POOLTHINGS } from './coach-pool-things.js';
import { P } from './places.js';
import { F } from './figures.js';

const { person, parasol, guard, kiosk, slide, ladder, block, board, towel } = POOLTHINGS;
const TAU = 2 * Math.PI;
/** Weeks between you and where things have shrunk to half, as in road.ts. */
const FAR = 2.4;
const SKIN = ['#f3c9a8', '#e0a884', '#a8704f', '#fbdcc1'];

/** The pool for one size of the page. `kit` holds the helpers of scene.js. */
const pool = ({ ctx, page, size, goal, wide, u, hash, make, horizon, ease }) => {
	const { w, h, me, rise } = size;
	/** The middle of your lane; a little to the left, so the words have room. */
	const mid = w / 2 - (wide ? 90 : 46);
	/** Half the width of a lane, the number of lanes, and where the water ends. */
	const half = 92 * u;
	const lanes = wide ? 5 : 3;
	const edge = half * lanes;
	/** You touch the wall with long arms. */
	const wall = goal + 0.4;
	/** Where a place is, without bends; behind you the lines simply go on. */
	const spot = (place, at) => {
		const d = place - at;
		const s = FAR / (Math.max(d, -1.75) + FAR);
		return { d, s, x: mid, y: me + rise * (s - 1) };
	};
	/** A long strip from `a` to `b` beside the middle, between two places. */
	const strip = (path, a, b, near, far) => {
		path.moveTo(mid + a * near.s, near.y);
		path.lineTo(mid + a * far.s, far.y);
		path.lineTo(mid + b * far.s, far.y);
		path.lineTo(mid + b * near.s, near.y);
		path.closePath();
	};
	/** Fills a shape with one color. */
	const paint = (path, color, alpha = 1) => {
		ctx.globalAlpha = alpha;
		ctx.fillStyle = color;
		ctx.fill(path);
	};
	/** The place at the lower edge of the page. */
	const NEAR = -1.7;

	/** Everything you see through the water. */
	const bottom = (at) => {
		page();
		const [near, far] = [spot(at + NEAR, at), spot(wall, at)];
		// Rows of tiles across the bottom.
		const rows = new Path2D();
		for (let n = Math.ceil((at - 1.2) / 0.2); n * 0.2 < Math.min(wall, at + 5); n++) {
			const p = spot(n * 0.2, at);
			rows.rect(mid - edge * p.s, p.y, 2 * edge * p.s, Math.max(0.5, 1.5 * p.s));
		}
		for (let x = -edge; x <= edge; x += half / 2) strip(rows, x - 0.8, x + 0.8, near, far);
		paint(rows, '#ffffff', 0.13);
		// The dark line on the bottom of every lane, ending in a T before the wall.
		const lines = new Path2D();
		const end = spot(wall - 0.35, at);
		for (let lane = -(lanes - 1); lane <= lanes - 1; lane += 2) {
			const x = lane * half;
			const [left, right] = [[], []];
			for (let i = 0; i <= 26; i++) {
				const s = near.s + ((end.s - near.s) * i) / 26;
				const y = me + rise * (s - 1);
				// The surface bends the line a little, always at the same place in the pool.
				const place = at + FAR / s - FAR;
				const sway = Math.sin(place * 17 + lane) * 2.4 + Math.sin(place * 31) * 1.2;
				left.push([mid + (x - 9 * u + sway) * s, y]);
				right.unshift([mid + (x + 9 * u + sway) * s, y]);
			}
			[...left, ...right].forEach(([a, b], i) => (i ? lines.lineTo(a, b) : lines.moveTo(a, b)));
			lines.closePath();
			lines.rect(mid + (x - 30 * u) * end.s, end.y - 5 * end.s, 60 * u * end.s, 11 * end.s);
		}
		paint(lines, '#0b4f78', 0.34);
	};
	/** The net of light that the sun draws on the bottom. */
	const light = (at) => {
		page();
		const [gap, row] = [48 * u, 0.2];
		/** A knot of the net; every knot has its own fixed place in the pool. */
		const knot = (n, i) => {
			const p = spot((n + (hash(n, i + 40) - 0.5) * 0.7) * row, at);
			return [mid + (i + (n % 2 ? 0.5 : 0) + (hash(i + 90, n) - 0.5) * 0.6) * gap * p.s, p.y, p.s];
		};
		ctx.strokeStyle = '#f2ffff';
		ctx.lineCap = 'butt';
		ctx.lineJoin = 'bevel';
		const reach = Math.ceil(edge / gap);
		for (let n = Math.floor((at - 1.35) / row); n * row < Math.min(wall, at + 2.5); n++) {
			const { s, y } = spot(n * row, at);
			const strong = 0.27 * ease(0.5, 0.76, s);
			if (strong < 0.02 || y > h + 50) continue;
			const [net, across] = [new Path2D(), new Path2D()];
			let drawing = false;
			for (let i = -reach; i <= reach; i++) {
				const [a, b] = [knot(n, i), knot(n, i + 1)];
				if (Math.max(a[0], b[0]) < -20 || Math.min(a[0], b[0]) > w + 20) {
					drawing = false;
					continue;
				}
				const c = knot(n + 1, n % 2 ? i + 1 : i);
				// One long thread across the lanes, and short ones from it to the next.
				if (!drawing) net.moveTo(a[0], a[1]);
				drawing = true;
				net.quadraticCurveTo(
					(a[0] + b[0]) / 2,
					(a[1] + b[1]) / 2 + (hash(n, i) - 0.3) * 20 * s,
					b[0],
					b[1]
				);
				across.moveTo(a[0], a[1]);
				across.quadraticCurveTo(
					(a[0] + c[0]) / 2 + (hash(i, n) - 0.5) * 24 * s,
					(a[1] + c[1]) / 2,
					c[0],
					c[1]
				);
			}
			net.addPath(across);
			ctx.globalAlpha = strong;
			ctx.lineWidth = 3.2 * s * Math.sqrt(u);
			ctx.stroke(net);
		}
	};
	/** The ropes between the lanes: floats in red and white, blue and white further out. */
	const ropes = (at) => {
		page();
		const end = spot(wall, at);
		for (let side = -lanes + 2; side <= lanes - 2; side += 2) {
			const x = side * half;
			const mine = Math.abs(side) === 1;
			const shade = new Path2D();
			strip(shade, x - 13 * u, x - 2 * u, spot(at + NEAR, at), end);
			paint(shade, '#0b4f78', 0.2);
			const [red, white, glow] = [new Path2D(), new Path2D(), new Path2D()];
			const step = 0.05;
			const last = Math.min(wall, at + 4.5);
			for (let n = Math.ceil(last / step) - 1; n * step > at - 1.35; n--) {
				const p = spot(Math.min(n * step, wall), at);
				if (p.y > h + 20) break;
				const [cx, r] = [mid + x * p.s, 6.6 * p.s * u];
				// Close to both walls the floats have one color.
				const one = n * step > wall - 0.9 || Math.floor(n / 5) % 2 === 0;
				const path = one ? red : white;
				path.moveTo(cx + r, p.y);
				path.ellipse(cx, p.y, r, r * 0.84, 0, 0, TAU);
				if (p.s > 0.5) {
					glow.moveTo(cx + r * 0.7, p.y - r * 0.34);
					glow.ellipse(cx + r * 0.2, p.y - r * 0.34, r * 0.5, r * 0.26, 0, 0, TAU);
				}
			}
			if (wall > last) {
				// Far away the floats melt into one line.
				const line = new Path2D();
				strip(line, x - 5 * u, x + 5 * u, spot(last, at), end);
				paint(line, mine ? '#f59a8c' : '#8fc0e4');
			}
			paint(white, '#ffffff');
			paint(red, mine ? '#ee4d39' : '#2f7fc8');
			paint(glow, '#ffffff', 0.6);
		}
	};
	/** The edge of the pool, the deck with its tiles and the lawn. */
	const deck = (at) => {
		page();
		const near = spot(at + NEAR, at);
		const end = spot(wall, at);
		const wide2 = 4200 * u;
		/** The deck and the lawn behind the end of the pool. */
		const [stone, grass] = [spot(wall + 0.95, at), edge + 250 * u];
		const lawn = ctx.createLinearGradient(0, horizon, 0, me);
		lawn.addColorStop(0, '#58b583');
		lawn.addColorStop(1, '#8fd48a');
		ctx.globalAlpha = 1;
		ctx.fillStyle = lawn;
		ctx.fillRect(0, horizon - 1, w, Math.max(0, stone.y - horizon + 2));
		const sides = new Path2D();
		for (const s of [-1, 1]) strip(sides, s * (edge - 1), s * wide2, near, end);
		sides.rect(0, stone.y, w, end.y - stone.y + 1);
		const floor = ctx.createLinearGradient(0, horizon, 0, me + 60);
		floor.addColorStop(0, '#f3dfbd');
		floor.addColorStop(1, '#fdf1da');
		paint(sides, floor);
		const fields = new Path2D();
		for (const s of [-1, 1]) strip(fields, s * grass, s * wide2, near, stone);
		paint(fields, lawn);
		// Mown stripes: every second band of grass is lighter.
		const bands = new Path2D();
		for (let n = Math.floor((at - 1) / 0.55); n * 0.55 < at + 14; n++) {
			if (n % 2) continue;
			const [a, b] = [spot(n * 0.55, at), spot((n + 1) * 0.55, at)];
			if (n * 0.55 > wall + 0.95) bands.rect(0, b.y, w, a.y - b.y);
			else for (const s of [-1, 1]) strip(bands, s * grass, s * wide2, a, b);
		}
		paint(bands, '#ffffff', 0.13);
		// The joints between the tiles of the deck.
		const joints = new Path2D();
		for (let n = Math.ceil((at - 1.2) / 0.3); n * 0.3 < at + 8; n++) {
			const p = spot(n * 0.3, at);
			if (n * 0.3 > wall + 0.95) break;
			const thick = Math.max(0.6, 2 * p.s);
			if (n * 0.3 > wall) joints.rect(0, p.y, w, thick);
			else
				for (const s of [-1, 1])
					joints.rect(
						s > 0 ? mid + (edge + 30 * u) * p.s : mid - grass * p.s,
						p.y,
						(grass - edge - 30 * u) * p.s,
						thick
					);
		}
		for (let x = edge + 85 * u; x < grass; x += 55 * u)
			for (const s of [-1, 1]) strip(joints, s * x - 1, s * x + 1, near, stone);
		paint(joints, '#d8b98d', 0.6);
		const rim = new Path2D();
		for (const s of [-1, 1]) strip(rim, s * grass - 4, s * grass + 4, near, stone);
		paint(rim, '#ffffff', 0.8);
		// The inside of the pool above the water: a band of blue tiles, then the rounded white edge.
		const [tiles, lip, under] = [new Path2D(), new Path2D(), new Path2D()];
		for (const s of [-1, 1]) {
			strip(tiles, s * edge, s * (edge + 11 * u), near, end);
			strip(lip, s * (edge + 11 * u), s * (edge + 36 * u), near, end);
		}
		strip(under, edge - 26 * u, edge, near, end);
		const k = end.s * u;
		/** A bar over the whole width of the far wall: so high above the water, and so far past the edge. */
		const across = (path, from, high, out) =>
			path.rect(
				mid - (edge + out * u) * end.s,
				end.y - (from + high) * k,
				2 * (edge + out * u) * end.s,
				high * k
			);
		across(tiles, 0, 13, 11);
		across(lip, 13, 11, 36);
		under.rect(mid - edge * end.s, end.y, 2 * edge * end.s, 9 * k);
		paint(under, '#0b4f78', 0.24);
		paint(tiles, '#2b86b8');
		const ticks = new Path2D();
		for (let n = Math.ceil((at - 1.1) / 0.08); n * 0.08 < Math.min(wall, at + 2.4); n++) {
			const p = spot(n * 0.08, at);
			for (const s of [-1, 1])
				ticks.rect(
					s > 0 ? mid + edge * p.s : mid - (edge + 11 * u) * p.s,
					p.y,
					11 * u * p.s,
					Math.max(0.5, 1.6 * p.s)
				);
		}
		for (let x = -edge; x < edge; x += 14 * u)
			ticks.rect(mid + x * end.s, end.y - 13 * k, Math.max(0.5, 1.6 * end.s), 13 * k);
		paint(ticks, '#bfe6f4', 0.75);
		paint(lip, '#ffffff');
	};

	/* ---- what stands around it ---- */
	const big = [-130, -215, 260, 235];
	const low = [-75, -160, 150, 175];
	/** A float on a rope: a round shape in the current outline. */
	const ball = (x, y, r) =>
		`<g transform="translate(${x} ${y}) scale(${r / 8})">` +
		F.dot([0, 0], 8, '#ffffff') +
		'<path d="M0 -8A8 8 0 0 1 7 -4L0 0zM7 4A8 8 0 0 1 0 8L0 0zM-7 -4L0 0L-7 4A8 8 0 0 1 -7 -4z" fill="#f0533f"/></g>';
	const ring =
		'<ellipse cx="0" cy="-27" rx="13" ry="5.500" fill="none" stroke="#ff8fa9" stroke-width="5"/>';
	const art = {
		sun1: make(parasol('#f0533f', '#fffaf0', '#2f8fd0', '#e0a884'), low, 1.1),
		sun2: make(parasol('#fbb13c', '#fffaf0', '#f0533f'), low, 1.1),
		sun3: make(parasol('#1d8fa0', '#fffaf0', '#fbb13c', '#a8704f'), low, 1.1),
		guard: make(guard(), low, 1.1),
		kiosk: make(kiosk(), [-100, -155, 200, 170], 1.1),
		slide: make(slide(), [-160, -215, 260, 235], 1.1),
		ladder: make(ladder(), [-20, -34, 56, 50], 1.1),
		block: make(block(), [-26, -42, 52, 46], 1.3),
		board: make(board('1500'), [-80, -148, 160, 152], 1.2),
		towel1: make(towel('#f0533f', '#fffaf0', true), low, 0.9),
		towel2: make(towel('#2f8fd0', '#bfe6f4', false), low, 0.9),
		him: make(person(SKIN[1], '#3a2e2a', '#2f7fc8', ball(13, -30, 8)), low, 1.1),
		her: make(person(SKIN[0], '#8a4a2a', '#e8568a', '', true), low, 1.1),
		kid: make(person(SKIN[3], '#c98a3a', '#fbb13c', ring), low, 1),
		dad: make(person(SKIN[2], '#2a1f1c', '#1d8388'), low, 1.1),
		tree1: make(
			P.trees(
				[
					[-44, 0, 128],
					[18, 3, 160],
					[70, 0, 118]
				],
				'#2f8a5c',
				'#63b878',
				'#7a5a44'
			),
			big,
			1
		),
		tree2: make(
			P.trees(
				[
					[-20, 0, 150],
					[42, 2, 122]
				],
				'#3a9a66',
				'#77c886',
				'#7a5a44'
			),
			big,
			1
		)
	};
	const things = [];
	/** Lays something beside the pool, at a place of the swim and so far aside. */
	const put = (place, x, name, k = 1) =>
		things.push({ place, kind: 'stand', x: x * u, draw: art[name], k, name });
	const deckAt = edge / u;
	const suns = ['sun1', 'sun2', 'sun3'];
	const walkers = ['him', 'her', 'kid', 'dad'];
	for (let n = 0; n * 0.95 < goal; n++)
		for (const side of [-1, 1]) {
			const place = n * 0.95 + (side > 0 ? 0.45 : 0) + 0.3;
			const turn = n + (side > 0 ? 1 : 0);
			// The lifeguard sits at the water, the others lie a little further back.
			if (turn % 5 === 3) put(place, side * (deckAt + 74), 'guard', 1.25);
			else put(place, side * (deckAt + 150 + 30 * hash(n, side + 7)), suns[turn % 3], 1.15);
			if (hash(n, side + 60) > 0.45)
				put(
					place + 0.45,
					side * (deckAt + 66 + 60 * hash(n, side + 11)),
					walkers[(turn + n) % 4],
					1.1
				);
			if (turn % 3 === 1) put(place + 0.2, side * (deckAt + 12), 'ladder', 1.1);
			put(
				place + 0.1,
				side * (deckAt + 350 + 150 * hash(n, side + 21)),
				turn % 2 ? 'towel1' : 'towel2',
				1.2
			);
			put(
				place + 0.3,
				side * (deckAt + 620 + 260 * hash(n, side + 31)),
				turn % 2 ? 'tree1' : 'tree2',
				1.25
			);
		}
	// Behind the finish: the blocks, the board, people who wait, and the lawn with the slide.
	for (let lane = -(lanes - 1); lane <= lanes - 1; lane += 2)
		put(wall + 0.1, (lane * half) / u, 'block', 1.25);
	put(wall + 0.34, 0, 'board', 1.05);
	for (const [x, name] of [
		[-205, 'her'],
		[-160, 'kid'],
		[-118, 'dad'],
		[124, 'him'],
		[168, 'her'],
		[212, 'dad'],
		[330, 'guard'],
		[-330, 'him']
	])
		put(wall + 0.3 + 0.1 * hash(x + 500), x, name, 1.15);
	for (const [far, x, name, k] of [
		[1.25, 330, 'slide', 1.5],
		[1.3, -290, 'kiosk', 1.35],
		[1.15, -70, 'towel1', 1.2],
		[1.45, 120, 'towel2', 1.2],
		[1.75, -60, 'sun2', 1.2],
		[1.95, 150, 'towel1', 1.2]
	])
		put(wall + far, x, name, k);
	for (let row = 0; row < 6; row++)
		for (let i = -7 - row * 2; i <= 7 + row * 2; i++)
			if (hash(i + 70, row) < 0.5 && !(row < 2 && Math.abs(i) < 3))
				put(
					wall + 1.7 + row * (0.8 + row * 0.25),
					i * 210 + 90 * hash(row, i + 30),
					hash(i, row) > 0.5 ? 'tree1' : 'tree2',
					1.3
				);

	/** The line of small flags over the pool, a little before the wall. */
	const flags = (p) => {
		page();
		const k = p.s * u;
		const out = (edge / u + 48) * k;
		ctx.strokeStyle = '#ffffff';
		ctx.lineCap = 'round';
		for (const s of [-1, 1]) {
			ctx.lineWidth = 5 * k;
			ctx.beginPath();
			ctx.moveTo(mid + s * out, p.y);
			ctx.lineTo(mid + s * out, p.y - 168 * k);
			ctx.stroke();
		}
		/** A point of the line with flags, from -1 at the left to 1 at the right; it hangs in the middle. */
		const at = (t) => [mid + out * t, p.y - (132 + 32 * t * t) * k];
		ctx.lineWidth = 1.6 * k;
		ctx.beginPath();
		for (let i = -20; i <= 20; i++) ctx.lineTo(...at(i / 20));
		ctx.stroke();
		const count = Math.round(out / (17 * k));
		const colors = ['#ee4d39', '#ffffff', '#ffc23d', '#2f8fd0'];
		colors.forEach((color, c) => {
			const path = new Path2D();
			for (let i = -count; i < count; i++) {
				if ((((i + 400) % 4) + 4) % 4 !== c) continue;
				const [a, b] = [at((i + 0.1) / count), at((i + 0.9) / count)];
				path.moveTo(...a);
				path.lineTo(...b);
				path.lineTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 23 * k);
				path.closePath();
			}
			paint(path, color);
		});
	};
	things.push({ place: wall - 0.42, kind: 'flags' });
	return { spot, bottom, light, ropes, deck, flags, things, half, edge, mid, wall, lanes };
};

/** The outdoor pool of the 1,500 m. */
export const POOLROAD = { pool };
