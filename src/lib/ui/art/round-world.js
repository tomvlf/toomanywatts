// SPDX-License-Identifier: Apache-2.0
// The label of a record on the Train page: a small round world with you on top of it. The land is
// painted as a straight strip and then bent around the play button, as a photo of a tiny planet: what
// is further from the button grows, so a house keeps its shape. Only a worker uses this file.
import { KIT } from './scene-kit.js';
import { ROUND, ROUNDLANDS } from './round-lands.js';
import { ROOMS } from './round-rooms.js';
import { SIDES } from './sides.js';

const { clamp, cloud, dice, dot, glass, lerp, range } = KIT;
const TAU = 2 * Math.PI;
/** How high a strip is, and where the road and the water lie on it. */
const [FOOT, ROAD, WATER] = [200, 183, 168];
/** How many times larger a land is painted than its strip: low land comes closer than mountains. */
const ZOOM = { hills: 1.12, outside: 1.42, lake: 1.08, river: 1.3, room: 1 };
/** How high you are on the label, in cm, and how wide. */
const YOU = {
	steady: { high: 176 },
	climb: { high: 188 },
	run: { high: 186 },
	row: { high: 128, water: true },
	machine: { high: 146 }
};
/** How much room a boat keeps straight around the rower, and how much its ends are pulled in. */
const [STRAIGHT, SHORT] = [46, 0.56];

/** An empty canvas and its tools. */
const sheet = (w, h) => {
	const canvas = new OffscreenCanvas(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
	return { canvas, ctx: canvas.getContext('2d') };
};
/**
 * Makes a square picture of `size` pixels by asking for each pixel where it comes from in `from`.
 * `find` gives that place, or null for nothing; with `loop` the picture goes on at its other end.
 */
const copy = (from, size, find, loop = false) => {
	const [w, h] = [from.width, from.height];
	const { data } = from.getContext('2d').getImageData(0, 0, w, h);
	const made = new ImageData(size, size);
	const out = made.data;
	for (let y = 0; y < size; y++)
		for (let x = 0; x < size; x++) {
			const place = find(x + 0.5, y + 0.5);
			if (!place) continue;
			const [u, v] = [place[0] - 0.5, clamp(place[1] - 0.5, 0, h - 1.001)];
			if (!loop && (u < 0 || u > w - 1)) continue;
			const [i, j] = [Math.floor(u), Math.floor(v)];
			const [f, t] = [u - i, v - j];
			const a = ((i % w) + w) % w;
			const b = (a + 1) % w;
			const [k0, k1, k2, k3] = [
				(j * w + a) * 4,
				(j * w + b) * 4,
				((j + 1) * w + a) * 4,
				((j + 1) * w + b) * 4
			];
			const [p0, p1, p2, p3] = [(1 - f) * (1 - t), f * (1 - t), (1 - f) * t, f * t];
			// Colors count as much as they cover, so an edge has no dark line.
			const [c0, c1, c2, c3] = [
				p0 * data[k0 + 3],
				p1 * data[k1 + 3],
				p2 * data[k2 + 3],
				p3 * data[k3 + 3]
			];
			const cover = c0 + c1 + c2 + c3;
			if (!cover) continue;
			const at = (y * size + x) * 4;
			for (let c = 0; c < 3; c++)
				out[at + c] =
					(data[k0 + c] * c0 + data[k1 + c] * c1 + data[k2 + c] * c2 + data[k3 + c] * c3) / cover;
			out[at + 3] = cover;
		}
	const { canvas, ctx } = sheet(size, size);
	ctx.putImageData(made, 0, 0);
	return canvas;
};

/**
 * The world between the button of radius `r0` and the edge of the label `r1`, in pixels of the page.
 * It gives the picture and how far from the middle the road lies.
 */
const bend = ({ world, pose, inner, r0, r1, q }) => {
	// One step along the strip is as long as one step away from the button.
	const zoom = ZOOM[world];
	const high = FOOT / zoom;
	const c = high / Math.log(r1 / r0);
	const w = TAU * c;
	const road = pose === 'row' ? WATER : ROAD;
	const ground = r0 * Math.exp((FOOT - road) / c);
	const s = Math.min(2, (q * r1 * 1.15) / c);
	const { canvas: strip, ctx } = sheet(w * s, high * s);
	ctx.scale(strip.width / w, strip.height / high);
	// The land stands on the foot of the strip; of the sky you see less.
	ctx.translate(0, high - FOOT);
	const g = { ctx, sun: 1, q: s, w, h: FOOT, x0: -w, x1: 2 * w };
	(world === 'room' ? ROOMS.room : ROUNDLANDS[world])(g, {
		w,
		h: FOOT,
		top: FOOT - high,
		road,
		k: 1,
		pose
	});
	const size = Math.ceil(r1 * 2 * q);
	const middle = size / 2;
	const picture = copy(
		strip,
		size,
		(x, y) => {
			const far = Math.hypot(x - middle, y - middle) / q;
			if (far > r1 + 1 || far < inner) return null;
			const turn = Math.atan2(x - middle, middle - y);
			return [
				(0.5 + turn / TAU) * strip.width,
				(high - Math.log(Math.max(r0, far) / r0) * c) * (strip.height / high)
			];
		},
		true
	);
	return { picture, ground };
};
/** Clouds around the world, each upright on its own place and none of them behind your head. */
const clouds = (ctx, [light, dark], r0, r1) => {
	const roll = dice(9);
	const n = clamp(Math.round((TAU * r1) / 135), 4, 6);
	const free = 0.56;
	range(n, (i) => {
		const turn = free + ((i + 0.5 + (roll() - 0.5) * 0.3) / n) * (TAU - 2 * free);
		const size = (r1 - r0) * lerp(0.36, 0.6, (i * 0.62) % 1);
		ctx.save();
		ctx.rotate(turn);
		cloud(
			{ ctx, sun: 1 },
			0,
			-lerp(r0, r1, lerp(0.6, 0.8, (i * 0.37 + 0.3) % 1)),
			size,
			light,
			dark,
			i + 3
		);
		ctx.restore();
	});
};
/** Puts a boat on the round water: the rower stays straight, and the ends follow the water. */
const afloat = (ctx, you, { ground, k, q, r1 }) => {
	const [x0, y0, wide, high] = SIDES.POSES.row.box;
	const s = Math.min(you.width / wide, k * q * 1.6);
	const { canvas: flat, ctx: tools } = sheet(wide * s, high * s);
	tools.imageSmoothingQuality = 'high';
	tools.drawImage(you, 0, 0, flat.width, flat.height);
	const size = Math.ceil(r1 * 2 * q);
	const middle = size / 2;
	const a = STRAIGHT * k;
	const round = ground * 0.94;
	const boat = copy(flat, size, (px, py) => {
		const [x, y] = [(px - middle) / q, (middle - py) / q];
		if (y < 0) return null;
		const side = Math.sign(x) || 1;
		let [along, up] = [Math.abs(x), y - ground];
		if (along > a) {
			const [dx, dy] = [along - a, y - ground + round];
			along = a + (Math.atan2(dx, dy) * round) / SHORT;
			up = Math.hypot(dx, dy) - round;
		}
		const [cx, cy] = [(side * along) / k - x0, -up / k - y0];
		return cy < 0 || cy > high ? null : [cx * s, cy * s];
	});
	ctx.drawImage(boat, -size / 2 / q, -size / 2 / q, size / q, size / q);
};
/**
 * The whole label on a canvas whose middle is the middle of the record: the world, its light, you, and
 * the shadow of the play button. Pixels of the page.
 */
const label = (ctx, { world, pose, button, hub, q }, you) => {
	const r1 = hub - 2.4;
	// On a large record the world is larger than the button, or you would stand on a marble.
	const r0 = Math.max(button + 3, r1 * 0.44);
	const { picture, ground } = bend({ world, pose, inner: button - 4, r0, r1, q });
	ctx.fillStyle = '#fff3df';
	dot(ctx, 0, 0, hub);
	ctx.save();
	ctx.beginPath();
	ctx.arc(0, 0, r1, 0, TAU);
	ctx.clip();
	ctx.drawImage(picture, -r1, -r1, r1 * 2, r1 * 2);
	// The world is a ball: it turns away from the light at the lower right.
	const shade = ctx.createRadialGradient(-r1 * 0.3, -r1 * 0.45, r1 * 0.5, 0, 0, r1 * 1.1);
	shade.addColorStop(0, glass('#1c1030', 0));
	shade.addColorStop(1, glass('#1c1030', 0.3));
	ctx.fillStyle = shade;
	ctx.fillRect(-r1, -r1, r1 * 2, r1 * 2);
	if (world in ROUND.CLOUDS) clouds(ctx, ROUND.CLOUDS[world], r0, r1);
	const { high, water } = YOU[pose];
	const k = ((r1 - ground) * 0.93) / high;
	if (!water) {
		// Your shadow lies on the round ground.
		const wide = (62 * k) / ground;
		ctx.strokeStyle = glass('#1c1030', 0.3);
		ctx.lineWidth = 5 * k;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.arc(0, 0, ground - 1.5 * k, -TAU / 4 - wide, -TAU / 4 + wide);
		ctx.stroke();
	}
	// Both wheels touch the round road, so the middle of the bike is a little lower than its top.
	const half = (pose === 'steady' || pose === 'climb' ? 50 : 0) * k;
	const low = half ? ground - Math.sqrt(Math.max(0, ground * ground - half * half)) : 0;
	ctx.save();
	ctx.translate(0, low * 0.9 - ground);
	ctx.scale(k, k);
	if (world === 'room') {
		// The machines are drawn with up as plus; their feet reach down to the round floor.
		ctx.save();
		ctx.scale(1, -1);
		const round = ground / k;
		ROOMS.MACHINES[pose]?.(
			{ ctx, sun: 1 },
			(x) => Math.sqrt(Math.max(0, round * round - x * x)) - round + (low * 0.9) / k
		);
		ctx.restore();
	}
	if (you && !water) {
		if (world === 'room' && pose === 'run') ctx.translate(0, -17);
		SIDES.draw(ctx, pose, you);
	}
	ctx.restore();
	if (you && water) afloat(ctx, you, { ground, k, q, r1 });
	// The label is a little lower than its edge.
	const edge = ctx.createRadialGradient(0, 0, r1 - 5, 0, 0, r1);
	edge.addColorStop(0, glass('#1c1030', 0));
	edge.addColorStop(1, glass('#1c1030', 0.34));
	ctx.fillStyle = edge;
	ctx.fillRect(-r1, -r1, r1 * 2, r1 * 2);
	// The button throws a shadow on the ground around it.
	const under = ctx.createRadialGradient(0, 2, button - 2, 0, 2, button + 9);
	under.addColorStop(0, glass('#1c1030', 0.6));
	under.addColorStop(1, glass('#1c1030', 0));
	ctx.fillStyle = under;
	dot(ctx, 0, 2, button + 9);
	ctx.restore();
	// The edge of the paper.
	ctx.strokeStyle = '#fff3df';
	ctx.lineWidth = hub - r1 + 0.8;
	ctx.beginPath();
	ctx.arc(0, 0, (hub + r1 - 0.8) / 2, 0, TAU);
	ctx.stroke();
};

/** The label with its world. */
export const ROUNDWORLD = { label };
