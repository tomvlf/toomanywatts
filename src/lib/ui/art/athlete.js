// SPDX-License-Identifier: Apache-2.0
// The Athlete page: you on the scale in a room with a round window. You and the cat are pictures of
// bodies in 3D (the folder figures, made by docs/prototypes/figures-3d); the room around them is
// drawn here. The places of the figure and the three labels come from body-layout.ts of the page.
import { D } from './draw.js';
import { P } from './places.js';
import { gradient, view as outside } from './room-views.js';
import { bottle, gear, heart, plant } from './room-things.js';

const { fill, line, n, at, id } = D;
const { range, group, clamp } = P;

/** The colours of the room: sea green for the man, violet for the woman. */
const ROOM = {
	man: {
		wall: ['#e4f4f0', '#c9e5df', '#aed4cd'],
		seam: ['#a9d0c9', '#f1fbf8'],
		low: ['#b7dbd5', '#9fcac3'],
		rim: ['#ffffff', '#dcefea', '#8bbdb5'],
		skirt: ['#f8fdfb', '#c3dfd9'],
		floor: ['#a88a68', '#c9a680', '#dcbd97'],
		gap: '#8a6c4d',
		rug: ['#2c7f80', '#236a6c', '#eef8f5', '#f2b04a'],
		ink: '#0d3338',
		wood: ['#d9b48a', '#a97b55', '#f0d3ac'],
		ribbon: ['#2c8f92', '#1d6a70'],
		cloth: ['#f4faf8', '#2c8f92', '#8fb9b3'],
		plant: {
			pot: ['#f4f1ea', '#dcd8cc', '#b3b0a3'],
			leaf: ['#1d5c4c', '#2c7d62', '#3f9a74', '#62b98a', '#c9ecd0']
		}
	},
	woman: {
		wall: ['#ebe5fc', '#d6ccf5', '#beb1ea'],
		seam: ['#b9abe8', '#f6f2ff'],
		low: ['#c6baf0', '#b1a3e4'],
		rim: ['#ffffff', '#e9e3fb', '#a394dc'],
		skirt: ['#fdfbff', '#cfc4f2'],
		floor: ['#a0809a', '#bf9db4', '#d6b8c9'],
		gap: '#83647f',
		rug: ['#6a55c2', '#5744a8', '#f6f1ff', '#f2b04a'],
		ink: '#24164f',
		wood: ['#dcb39a', '#a77c78', '#f4d8c5'],
		ribbon: ['#7a63d6', '#5744a8'],
		cloth: ['#faf7ff', '#7a63d6', '#aa9bdc'],
		plant: {
			pot: ['#f8f2f6', '#e0d5e2', '#b5a7c2'],
			leaf: ['#2b5a5c', '#3b7a74', '#4f9688', '#77b5a0', '#d5efe2']
		}
	}
};

/** The picture of a standing figure, in cm around the feet, and where its heart and its leg are. */
const FIGURE = {
	ride: { box: [-46, -190, 92, 208], leg: -53 },
	run: { box: [-46, -190, 92, 208], leg: -60 },
	swim: { box: [-46, -190, 92, 208], leg: -53 },
	row: { box: [-46, -222, 102, 240], leg: -53 }
};
/** The picture of the cat, in cm around its feet. */
const CAT = [-25, -38, 46, 42];
/** The part of that picture with the tail, and how its frames lie in their file. */
const TAIL = { box: [-25, -20, 31, 23], frames: 24, columns: 8 };

/**
 * The room in two layers, because you are a picture of your own between them: `back` is the room with
 * your shadow, `front` the heart, the bottle and the dotted lines. `you` and `cat` say where those two
 * pictures go: left, top, width and height in pixels.
 */
const room = ({ w, h, place, sport, who, labels, full, kg }) => {
	const C = ROOM[who];
	const defs = [];
	/** The tones of the front layer, which is a drawing of its own. */
	const near = [];
	/** A tone that this drawing keeps for itself. */
	const tone = (stops, along, units) => gradient(defs, stops, along, units);
	const { wide, cx, z } = place;
	const floor = place.y(404);
	const k = z * 2.02;
	const r = place.high * 0.46 - (wide ? 6 : 4);
	const cy = place.y(190);
	// On a phone you stand a little to the right, so that the scale is clear of the bottle.
	const x = wide ? cx : cx + clamp(114 + 33 * k - cx, 4, 14);
	const u = wide ? 1 : 0.6;
	const blur = id('soft');
	defs.push(
		`<filter id="${blur}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${n(10 * u)}"/></filter>`
	);

	/* ---- the wall ---- */
	const shine = id('wall');
	defs.push(
		`<radialGradient id="${shine}" gradientUnits="userSpaceOnUse" cx="${n(cx - r * 0.3)}" cy="${n(cy - r * 0.5)}" r="${n(Math.max(w, h) * 0.85)}"><stop offset="0" stop-color="${C.wall[0]}"/><stop offset=".55" stop-color="${C.wall[1]}"/><stop offset="1" stop-color="${C.wall[2]}"/></radialGradient>`
	);
	const gap = 64 * u;
	const rail = floor - 62 * k;
	const seams = range(
		Math.ceil(w / gap) + 2,
		(i) => cx + (i - Math.ceil(w / gap / 2) - 0.5) * gap
	).filter((v) => v > -2 && v < w + 2);
	const wall =
		`<rect width="${w}" height="${n(floor + 2)}" fill="url(#${shine})"/>` +
		line(seams.map((v) => `M${n(v)} 0V${n(rail)}`).join(''), C.seam[0], 1.3, 'opacity=".55"') +
		line(seams.map((v) => `M${n(v + 1.4)} 0V${n(rail)}`).join(''), C.seam[1], 1.1, 'opacity=".8"') +
		`<rect y="${n(rail)}" width="${w}" height="${n(floor - rail)}" fill="${tone([
			[0, C.low[0]],
			[1, C.low[1]]
		])}"/>` +
		/* Sunk panels along the lower wall, dark on the side of the light and lit at the other. */
		seams
			.filter((_, i) => i % 2 === 0)
			.map((v) => {
				const [a, b, c, d] = [v + gap * 0.18, rail + 11 * k, gap * 1.64, floor - rail - 23 * k];
				return (
					`<rect x="${n(a)}" y="${n(b)}" width="${n(c)}" height="${n(d)}" fill="${C.low[0]}" opacity=".55"/>` +
					line(
						`M${n(a)} ${n(b + d)}V${n(b)}H${n(a + c)}`,
						C.rim[2],
						1.6 * u + 0.4,
						'opacity=".7"'
					) +
					line(`M${n(a)} ${n(b + d)}H${n(a + c)}V${n(b)}`, C.seam[1], 1.6 * u + 0.4, 'opacity=".9"')
				);
			})
			.join('') +
		`<rect y="${n(rail - 2.4 * k)}" width="${w}" height="${n(4.4 * k)}" fill="${C.skirt[0]}"/><rect y="${n(rail + 1 * k)}" width="${w}" height="${n(1.4 * k)}" fill="${C.skirt[1]}"/><rect y="${n(rail + 2.4 * k)}" width="${w}" height="${n(1.8 * k)}" fill="${C.ink}" opacity=".1"/>`;

	/* ---- the floor, its boards running towards you ---- */
	const deep = h - floor;
	const board = 40 * u;
	const boards = range(Math.ceil(w / board) + 10, (i) => {
		const v = cx + (i - Math.ceil(w / board / 2) - 5) * board;
		/** Where the board's side is at a share of the way from the wall to you. */
		const side = (e, t) => cx + (e - cx) * (1 + (deep / h) * 3.4 * t);
		return { a: (t) => side(v, t), b: (t) => side(v + board, t), i };
	});
	const ground =
		`<rect y="${n(floor)}" width="${w}" height="${n(deep + 2)}" fill="${tone([
			[0, C.floor[0]],
			[0.45, C.floor[1]],
			[1, C.floor[2]]
		])}"/>` +
		boards
			.map(({ a, b, i }) => {
				const dark = (i * 7) % 5;
				return fill(
					`M${n(a(0))} ${n(floor)}H${n(b(0))}L${n(b(1))} ${h}H${n(a(1))}z`,
					dark < 2 ? C.gap : '#fff',
					`opacity="${[0.16, 0.08, 0.02, 0.1, 0.05][dark]}"`
				);
			})
			.join('') +
		line(
			boards
				.map(({ a, b, i }) => {
					const t = 0.14 + ((i * 37) % 10) * 0.075;
					return `M${n(a(0))} ${n(floor)}L${n(a(1))} ${h}M${n(a(t))} ${n(floor + deep * t)}H${n(b(t))}`;
				})
				.join(''),
			C.gap,
			1.3 * u + 0.2,
			'opacity=".55"'
		) +
		/* The light of the window on the boards. */
		`<ellipse cx="${n(cx + r * 0.24)}" cy="${n(floor + deep * 0.42)}" rx="${n(r * 0.94)}" ry="${n(deep * 0.36)}" fill="#fff6dc" opacity=".5" filter="url(#${blur})"/>` +
		`<rect y="${n(floor)}" width="${w}" height="${n(7 * k)}" fill="${tone([
			[0, C.ink, 0.24],
			[1, C.ink, 0.01]
		])}"/>`;
	const high = 9.4 * k;
	const skirting =
		`<rect y="${n(floor - high)}" width="${w}" height="${n(high)}" fill="${tone([
			[0, C.skirt[0]],
			[0.7, C.skirt[0]],
			[1, C.skirt[1]]
		])}"/>` +
		line(`M0 ${n(floor - high)}H${w}`, '#fff', 1.6) +
		line(`M0 ${n(floor - high * 0.74)}H${w}`, C.skirt[1], 1.2) +
		line(`M0 ${n(floor)}H${w}`, C.ink, 1.6, 'opacity=".35"');

	/* ---- the round window ---- */
	const pane = id('pane');
	const t = 11.5 * k * 0.5;
	defs.push(`<clipPath id="${pane}"><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"/></clipPath>`);
	/** One ring of the window's frame. */
	const ring = (radius, width, paint, more = '') =>
		`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(radius)}" fill="none" stroke="${paint}" stroke-width="${n(width)}" ${more}/>`;
	const diagonal = [0.15, 0.1, 0.85, 0.9];
	const view =
		`<circle cx="${n(cx + 7 * u)}" cy="${n(cy + 11 * u)}" r="${n(r + t * 1.1)}" fill="${C.ink}" opacity=".3" filter="url(#${blur})"/>` +
		`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r + t)}" fill="${C.rim[1]}"/>` +
		`<g clip-path="url(#${pane})"><g transform="translate(${n(cx)} ${n(cy)}) scale(${n((r / 190) * 1000) / 1000})">${outside(sport, who, defs)}</g>` +
		/* The wall is thick: the frame throws a shadow on the glass, and the glass shines. */
		`<circle cx="${n(cx + 5 * u)}" cy="${n(cy + 7 * u)}" r="${n(r + 5 * u)}" fill="none" stroke="${C.ink}" stroke-width="${n(17 * u)}" opacity=".26" filter="url(#${blur})"/>` +
		fill(
			`M${at([cx - r * 0.5, cy - r])}L${at([cx - r * 0.16, cy - r])}L${at([cx - r * 0.86, cy + r])}L${at([cx - r * 1.2, cy + r])}zM${at([cx - r * 0.06, cy - r])}L${at([cx + r * 0.02, cy - r])}L${at([cx - r * 0.68, cy + r])}L${at([cx - r * 0.76, cy + r])}z`,
			'#fff',
			'opacity=".1"'
		) +
		`</g>` +
		ring(
			r + t * 0.5,
			t,
			tone(
				[
					[0, C.rim[0]],
					[0.5, C.rim[1]],
					[1, C.rim[2]]
				],
				diagonal
			)
		) +
		ring(
			r + t * 0.98,
			1.6,
			tone(
				[
					[0, '#ffffff'],
					[1, C.rim[2]]
				],
				diagonal
			)
		) +
		ring(
			r + t * 0.3,
			t * 0.34,
			tone(
				[
					[0, C.rim[2]],
					[0.5, C.rim[1]],
					[1, C.rim[0]]
				],
				diagonal
			)
		) +
		ring(r + 0.5, 1.6 * u + 0.6, C.ink, 'opacity=".28"');

	/* ---- the rug ---- */
	const mid = floor + 12 * k;
	const rx = Math.min(70 * k, wide ? 999 : w * 0.47);
	/** One band of the rug, a share of its whole size. */
	const oval = (share, paint, more = '') =>
		`<ellipse cx="${n(x)}" cy="${n(mid)}" rx="${n(rx * share)}" ry="${n(9.6 * k * share)}" ${more || `fill="${paint}"`}/>`;
	const rug =
		`<ellipse cx="${n(x + 2 * k)}" cy="${n(mid + 1.6 * k)}" rx="${n(rx * 1.02)}" ry="${n(9.8 * k)}" fill="${C.ink}" opacity=".22"/>` +
		`<ellipse cx="${n(x)}" cy="${n(mid + 0.9 * k)}" rx="${n(rx)}" ry="${n(9.6 * k)}" fill="${C.rug[1]}"/>` +
		oval(
			1,
			tone(
				[
					[0, C.rug[1]],
					[0.35, C.rug[0]],
					[1, C.rug[0]]
				],
				[0, 0, 1, 0.4]
			)
		) +
		oval(0.93, '', `fill="none" stroke="${C.rug[2]}" stroke-width="${n(1.5 * k)}"`) +
		oval(0.84, '', `fill="none" stroke="${C.rug[3]}" stroke-width="${n(0.6 * k)}"`) +
		oval(
			0.66,
			'',
			`fill="none" stroke="${C.rug[2]}" stroke-width="${n(0.5 * k)}" stroke-dasharray="${n(2.4 * k)} ${n(2 * k)}"`
		);

	/* ---- you ---- */
	const { box: frame, leg } = FIGURE[sport];
	const her = who === 'woman';
	const beat = [her ? 7 : 7.6, her ? -126 : -135.5];
	const turn = kg === null ? 0 : clamp((kg - 72) * 1.2 + 5, -70, 70);
	const shadow =
		`<ellipse cx="${n(x + 3 * k)}" cy="${n(floor + 16.5 * k)}" rx="${n(38 * k)}" ry="${n(3.4 * k)}" fill="${C.ink}" opacity=".42" filter="url(#${blur})"/>` +
		`<ellipse cx="${n(x + 0.6 * k)}" cy="${n(floor + 16.6 * k)}" rx="${n(34.5 * k)}" ry="${n(1.7 * k)}" fill="${C.ink}" opacity=".5"/>`;
	const worn = group(
		x,
		floor,
		k,
		`<g transform="translate(0 16) rotate(${n(turn)})">${fill('M-.700 0L-.250 -6.700H.250L.700 0z', '#f0533f')}</g><circle cx="0" cy="16" r="1.500" fill="#24343d"/>` +
			group(...beat, 1.02, heart(near))
	);

	/* ---- beside you ---- */
	const s = k * (wide ? 1.12 : 1.02);
	const catX = wide ? Math.max(70, cx - r - 30 * k) : 47;
	const bottleX = wide ? Math.max(cx - r + 12 * k, catX + 29 * s) : 103;
	const beside =
		`<ellipse cx="${n(catX + 1 * s)}" cy="${n(floor + 11.6 * k)}" rx="${n(17 * s)}" ry="${n(2.6 * s)}" fill="${C.ink}" opacity=".34"/>` +
		`<ellipse cx="${n(bottleX + 2.4 * s)}" cy="${n(floor + 15.2 * k)}" rx="${n(7.4 * s)}" ry="${n(1.5 * s)}" fill="${C.ink}" opacity=".34"/>` +
		group(bottleX, floor + 15.4 * k, s * 1.12, bottle(full, near));
	const side = cx - r - t;
	const decor =
		(side > 150
			? group(
					Math.max(side * 0.5, side - 62 * k),
					cy - r * 0.42,
					Math.min(k, side / (sport === 'row' ? 136 : 104)),
					gear(sport, C, defs)
				)
			: '') +
		(w - cx - r - t > 110
			? group(
					Math.min(w - 30 * k, cx + r + t + 34 * k),
					floor + 8 * k,
					k * 0.86,
					plant(122, C.plant, defs)
				)
			: '');

	/* ---- a dotted line from a part of you to its label ---- */
	const lead = ([a, b], to) => {
		const [px, py] = [x + a * k, floor + b * k];
		const inX = px > to.x && px < to.x + to.w;
		const end = inX
			? [clamp(px, to.x + 14, to.x + to.w - 14), py < to.y ? to.y : to.y + to.h]
			: [px < to.x ? to.x : to.x + to.w, clamp(py, to.y + 14, to.y + to.h - 14)];
		return (
			line(
				`M${at([px, py])}L${at(end)}`,
				C.ink,
				wide ? 2.4 : 2,
				`stroke-dasharray="${wide ? '1 7' : '1 6'}"`
			) +
			`<circle cx="${n(px)}" cy="${n(py)}" r="${wide ? 6 : 4.2}" fill="#fff"/><circle cx="${n(px)}" cy="${n(py)}" r="${wide ? 3.4 : 2.4}" fill="${C.ink}"/>`
		);
	};
	const leads =
		(labels.hr ? lead([beat[0], beat[1] + 5.4], labels.hr) : '') +
		(labels.main ? lead([-11, leg], labels.main) : '') +
		(labels.kg ? lead([27, 8], labels.kg) : '');
	const back = wall + view + skirting + ground + decor + rug + shadow;
	/** A box around a place on the floor, in pixels. */
	const boxAt = ([a, b, c, d], px, py, size) => [px + a * size, py + b * size, c * size, d * size];
	return {
		back: `<defs>${defs.join('')}</defs>${back}`,
		front: `<defs>${near.join('')}</defs>${worn}${beside}${leads}`,
		you: boxAt(frame, x, floor, k),
		cat: boxAt(CAT, catX, floor + 11.6 * k, s)
	};
};

/** The Athlete page's drawing. */
export const ATHLETE = { room, CAT, TAIL };
