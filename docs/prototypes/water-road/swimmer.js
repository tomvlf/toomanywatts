// SPDX-License-Identifier: Apache-2.0
// The swimmer as the camera just behind and above them sees them: a cap, the shoulders and two arms
// that do a real front crawl. The joints are worked out in 3D, in centimetres: x to the right, y up
// out of the water, z ahead. One turn of `phase` is one stroke of both arms.

/** How far the camera looks down: the share of "ahead" and of "up" that you see as height. */
const [DOWN, UP] = [0.46, 0.89];
/** From 3D to the page; what is further ahead is a little smaller. */
const flat = ([x, y, z]) => {
	const k = 1 / (1 + (z + 20) / 520);
	return [x * k, -(y * UP + z * DOWN) * k, k];
};
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
/** The way of the right hand through one stroke: the moment, and where the wrist is. */
const WAY = [
	[0, [15, 0, 56]],
	[0.12, [16, -7, 62]],
	[0.28, [22, -26, 44]],
	[0.44, [15, -38, 6]],
	[0.56, [21, -18, -34]],
	[0.62, [25, 2, -38]],
	[0.72, [46, 11, -22]],
	[0.82, [51, 13, 8]],
	[0.92, [35, 11, 38]]
];
/** The wrist at a moment, along a smooth line through the points of WAY. */
const wristAt = (t) => {
	const last = WAY.length;
	let i = last - 1;
	while (WAY[i][0] > t) i--;
	const get = (j) => {
		const k = (j + last) % last;
		return [WAY[k][0] + Math.floor(j / last), WAY[k][1]];
	};
	const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
	const gap = c[0] - b[0];
	const s = (t - b[0]) / gap;
	return b[1].map((v, n) => {
		const into = ((c[1][n] - a[1][n]) / (c[0] - a[0])) * gap;
		const out = ((d[1][n] - v) / (d[0] - b[0])) * gap;
		const [s2, s3] = [s * s, s * s * s];
		return (
			(2 * s3 - 3 * s2 + 1) * v +
			(s3 - 2 * s2 + s) * into +
			(3 * s2 - 2 * s3) * c[1][n] +
			(s3 - s2) * out
		);
	});
};
/** The elbow between shoulder and wrist, on the side that `pole` points to; also a reachable wrist. */
const elbowOf = (from, to, one, two, pole) => {
	let way = to.map((v, i) => v - from[i]);
	let gap = Math.hypot(...way);
	const most = (one + two) * 0.985;
	if (gap > most) {
		way = way.map((v) => (v * most) / gap);
		gap = most;
	}
	const u = way.map((v) => v / gap);
	const along = (gap * gap + one * one - two * two) / (2 * gap);
	const off = Math.sqrt(Math.max(0, one * one - along * along));
	const dot = pole.reduce((sum, v, i) => sum + v * u[i], 0);
	const out = pole.map((v, i) => v - dot * u[i]);
	const size = Math.hypot(...out) || 1;
	return {
		elbow: from.map((v, i) => v + u[i] * along + (out[i] / size) * off),
		wrist: from.map((v, i) => v + way[i])
	};
};
/** A bump that is 1 at `mid` and 0 from `half` away on, on the circle of one stroke. */
const near = (t, mid, half) => {
	const far = Math.abs(((((t - mid) % 1) + 1.5) % 1) - 0.5);
	return far < half ? 0.5 + 0.5 * Math.cos((far / half) * Math.PI) : 0;
};

/** Draws the swimmer with the middle of the shoulders on [0, 0]. `look` holds the colours. */
export function drawSwimmer(ctx, phase, look, who = 'man') {
	const her = who === 'woman';
	const broad = her ? 15.5 : 18;
	const thick = her ? 0.84 : 1;
	const turn = ((phase % 1) + 1) % 1;
	/** The shoulder of the arm in the air is up: 1 is the right one, -1 the left one. */
	const roll = Math.cos((turn - 0.8) * 2 * Math.PI);

	/** A limb between two places in 3D, thick at both ends as given. */
	const limb = (a, b, ra, rb, color) => {
		const [p, q] = [flat(a), flat(b)];
		const [r1, r2] = [ra * p[2] * thick, rb * q[2] * thick];
		const angle = Math.atan2(q[1] - p[1], q[0] - p[0]);
		const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
		// The corner where a tapered limb leaves its round ends.
		const lean = long > Math.abs(r1 - r2) ? Math.acos((r1 - r2) / long) : 0;
		ctx.beginPath();
		ctx.arc(p[0], p[1], r1, angle + lean, angle - lean + 2 * Math.PI);
		ctx.arc(q[0], q[1], r2, angle - lean, angle + lean);
		ctx.closePath();
		ctx.fillStyle = color;
		ctx.fill();
	};
	/** The part of a limb above the water, or nothing. */
	const dry = (a, b) => {
		if (a[1] <= 0 && b[1] <= 0) return null;
		if (a[1] > 0 && b[1] > 0) return [a, b, 0, 1];
		const cut = a[1] / (a[1] - b[1]);
		const edge = mix(a, b, cut);
		return a[1] > 0 ? [a, edge, 0, cut] : [edge, b, cut, 1];
	};
	const arms = [1, -1].map((side) => {
		const t = (turn + (side < 0 ? 0.5 : 0)) % 1;
		const up = roll * side;
		const reach = near(t, 0.06, 0.4);
		const shoulder = [broad * (1 - 0.05 * reach), 1.5 + 5.5 * up, 2 + 11 * reach];
		const air = near(t, 0.79, 0.3);
		// In the air the elbow is the highest point; under water it stays wide.
		const pole = mix([1, 0.35, 0.1], [0.55, 1, -0.05], air);
		const joint = elbowOf(shoulder, wristAt(t), 29, 26, pole);
		const way = joint.wrist.map((v, i) => (v - joint.elbow[i]) / 26);
		// The hand hangs loose in the air and points ahead when it goes in.
		const ahead = mix(way, [-0.12, -0.5, 0.86], 0.55 * air);
		const size = Math.hypot(...ahead);
		const tip = joint.wrist.map((v, i) => v + (ahead[i] / size) * 16);
		const flip = ([x, y, z]) => [x * side, y, z];
		return {
			t,
			side,
			air,
			shoulder: flip(shoulder),
			elbow: flip(joint.elbow),
			wrist: flip(joint.wrist),
			tip: flip(tip)
		};
	});
	/** The three pieces of an arm, with their thickness. */
	const pieces = (a) => [
		[a.shoulder, a.elbow, 6.6, 4.9],
		[a.elbow, a.wrist, 4.9, 3.1],
		[a.wrist, a.tip, 3.5, 2.2]
	];

	/* Under the surface: the body and the pulling arm, only a soft shape in the water. */
	ctx.save();
	ctx.globalAlpha = 0.3;
	for (const a of arms)
		for (const [from, to, ra, rb] of pieces(a)) limb(from, to, ra, rb, look.deepSkin);
	ctx.restore();

	/** An oval on the water, as flat as the water looks from here. */
	const pool = (x, z, rx, rz, alpha, color = '#fff') => {
		const [px, py] = flat([x, 0, z]);
		ctx.globalAlpha = alpha;
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.ellipse(px, py, rx, rz * DOWN, 0, 0, 2 * Math.PI);
		ctx.fill();
	};
	ctx.save();
	// The dark water right around the body, and the white edge of it.
	pool(0, 3, broad + 19, 36, 0.16, look.dark);
	pool(0, 1, broad + 10, 25, 0.5);
	pool(0, 4, broad + 6.5, 21, 1, look.near);
	ctx.restore();

	/* The shoulders and the top of the back that come out of the water. */
	const [right, left] = arms;
	const [r, l] = [flat(right.shoulder), flat(left.shoulder)];
	const back = new Path2D();
	const low = flat([0, 0, -21]);
	back.moveTo(l[0] - 5.5, l[1] + 2);
	back.bezierCurveTo(l[0] - 5, l[1] - 6, l[0] + 4, l[1] - 7.5, -5.5, Math.min(l[1], r[1]) - 7);
	back.lineTo(5.5, Math.min(l[1], r[1]) - 7);
	back.bezierCurveTo(r[0] - 4, r[1] - 7.5, r[0] + 5, r[1] - 6, r[0] + 5.5, r[1] + 2);
	back.bezierCurveTo(r[0] + 3, r[1] + 9, 10, low[1] + 1, 0, low[1] + 1.5);
	back.bezierCurveTo(-10, low[1] + 1, l[0] - 3, l[1] + 9, l[0] - 5.5, l[1] + 2);
	ctx.fillStyle = look.skin;
	ctx.fill(back);
	ctx.save();
	ctx.clip(back);
	// The side that is turned away from the sun, the spine and the shoulder blades.
	ctx.fillStyle = look.skinShade;
	ctx.beginPath();
	ctx.ellipse(-roll * 15 - 7, 5, 15, 17, 0, 0, 2 * Math.PI);
	ctx.globalAlpha = 0.6;
	ctx.fill();
	ctx.globalAlpha = 1;
	if (her) {
		ctx.strokeStyle = look.suit;
		ctx.lineWidth = 3.6;
		ctx.beginPath();
		ctx.moveTo(-11, -14);
		ctx.quadraticCurveTo(-5, 0, 0, 4);
		ctx.quadraticCurveTo(5, 0, 11, -14);
		ctx.stroke();
		ctx.fillStyle = look.suit;
		ctx.fillRect(-20, 4, 40, 12);
	} else {
		ctx.strokeStyle = look.skinDeep;
		ctx.globalAlpha = 0.5;
		ctx.lineWidth = 1.1;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(0, -4);
		ctx.quadraticCurveTo(roll * 1.5, 3, 0, 9);
		ctx.moveTo(-9, -2 - roll * -2);
		ctx.quadraticCurveTo(-6, 2, -7, 6);
		ctx.moveTo(9, -2 - roll * 2);
		ctx.quadraticCurveTo(6, 2, 7, 6);
		ctx.stroke();
	}
	ctx.restore();

	/* An arm that is ahead of the head lies behind it in the picture. */
	const above = (a) => {
		pieces(a).forEach(([from, to, ra, rb], i) => {
			const part = dry(from, to);
			if (!part) return;
			const [p, q, s, e] = part;
			const [wa, wb] = [lerp(ra, rb, s), lerp(ra, rb, e)];
			limb(p, q, wa, wb, look.skinShade);
			/** The lit side, up and towards the sun. */
			const lit = (v) => [v[0] + 0.9, v[1] + 0.9, v[2]];
			limb(lit(p), lit(q), wa * 0.78, wb * 0.78, i === 2 ? look.skinLight : look.skin);
		});
	};
	// Where a hand goes in the water splashes up, behind the head in the picture.
	ctx.save();
	ctx.fillStyle = '#fff';
	for (const a of arms) {
		const into = near(a.t, 0.03, 0.13);
		if (into <= 0) continue;
		const [x, y] = flat([a.tip[0], 0, a.tip[2] - 3]);
		ctx.globalAlpha = 0.9 * into;
		for (let i = 0; i < 7; i++) {
			const way = (i / 6) * Math.PI;
			const far = 7 + ((i * 5) % 4) + 5 * (1 - into);
			ctx.beginPath();
			ctx.arc(x + Math.cos(way) * far, y - Math.sin(way) * far * 0.8, 1.9 - (i % 3) * 0.45, 0, 7);
			ctx.fill();
		}
		ctx.beginPath();
		ctx.ellipse(x, y, 9, 3, 0, 0, 7);
		ctx.fill();
	}
	ctx.restore();
	const ahead = (a) => a.wrist[2] > 20;
	for (const a of arms) if (ahead(a)) above(a);

	/* The head: a cap with its seam, the strap of the goggles, and the neck. */
	const turned = Math.max(0, roll) ** 3;
	const [hx, hy] = flat([roll * 1.4, 5, 20]);
	limb([0, 2, 5], [roll * 1, 4, 15], 6.6, 6.2, look.skinShade);
	ctx.save();
	ctx.translate(hx, hy);
	ctx.rotate(roll * 0.13);
	const skull = new Path2D();
	skull.ellipse(0, 0, 10, 12, 0, 0, 2 * Math.PI);
	// The ear and the cheek show on the side where the swimmer breathes.
	if (turned > 0.02) {
		ctx.fillStyle = look.skin;
		ctx.beginPath();
		ctx.ellipse(3 + turned * 4.5, 3, 7.5, 7.5, 0.3, 0, 2 * Math.PI);
		ctx.fill();
	}
	ctx.fillStyle = look.cap;
	ctx.fill(skull);
	ctx.clip(skull);
	ctx.fillStyle = look.capDark;
	ctx.beginPath();
	ctx.ellipse(-7.5, 5, 9.5, 13, 0.25, 0, 2 * Math.PI);
	ctx.fill();
	ctx.strokeStyle = look.strap;
	ctx.lineWidth = 2.6;
	ctx.beginPath();
	ctx.moveTo(-12, 1.5);
	ctx.quadraticCurveTo(0, 6.5, 12, 1.5);
	ctx.stroke();
	ctx.strokeStyle = '#fff';
	ctx.globalAlpha = 0.75;
	ctx.lineWidth = 1.7;
	ctx.lineCap = 'round';
	ctx.beginPath();
	ctx.moveTo(1 + turned * 2, -9.5);
	ctx.quadraticCurveTo(6.5, -8, 7.5, -2.5);
	ctx.stroke();
	ctx.restore();

	for (const a of arms) if (!ahead(a)) above(a);

	/* Drops that fall from the hand in the air. */
	ctx.save();
	ctx.fillStyle = '#fff';
	for (const a of arms) {
		if (a.air > 0.25) {
			ctx.globalAlpha = 0.85 * a.air;
			for (let i = 0; i < 4; i++) {
				const fall = (a.t * 7 + i * 0.27) % 1;
				const from = mix(a.wrist, a.tip, (i % 3) / 2);
				const [x, y] = flat([from[0], from[1] * (1 - fall * fall), from[2] - 2]);
				ctx.beginPath();
				ctx.arc(x, y + 2, 1.15, 0, 7);
				ctx.fill();
			}
		}
	}
	ctx.restore();
}
