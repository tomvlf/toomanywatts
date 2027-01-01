// SPDX-License-Identifier: Apache-2.0
// The swimmer and the rower, built on the joints of figures.js, in the same centimetres. The
// swimmer's water lies on y = 0 and the swimmer moves to the right. The rower's seat lies on y = 0,
// the water on y = 21; the boat moves to the right, so the rower looks to the left, as in a real one.
// Faces stay empty.
// Copied from docs/prototypes/home/../water/swimmers.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
export const W = (() => {
	const { add, sub, mix, turn, blob, bend, fill, line, n, at } = D;
	const { WHO, fold, inside, beside, wave, flow, dot, ring, flat } = F;

	/* ---- the swimmer ---- */
	/** A head with a cap and goggles, turned by some degrees: 0 looks to the right, 90 down. */
	const swimHead = (mid, tilt, c) => {
		/** A point of the head, tilted along with it. */
		const p = (x, y) => at(add(mid, turn([x * 1.06, y * 1.06], tilt)));
		const face = `M${p(9, -7)}C${p(10.8, -4)} ${p(11.2, -1.4)} ${p(11.2, 1)}C${p(11.2, 3.6)} ${p(10.6, 5)} ${p(10.4, 6.6)}C${p(10.4, 9.4)} ${p(8.8, 11.8)} ${p(6, 12)}C${p(2.8, 12.2)} ${p(-0.6, 10.4)} ${p(-3, 7.4)}L${p(-7.6, 4)}L${p(-8, -8)}L${p(2, -12)}z`;
		const cap = `M${p(10.6, -6.6)}C${p(10.8, -12.6)} ${p(5.6, -16)} ${p(-1, -15.8)}C${p(-9.4, -15.6)} ${p(-13, -9)} ${p(-12, -2.4)}C${p(-11.4, 1.6)} ${p(-9.6, 4.6)} ${p(-7.4, 5.6)}C${p(-5.6, 4.4)} ${p(-4.4, 1.6)} ${p(-2.6, -0.6)}C${p(1.4, -4.4)} ${p(6.4, -6)} ${p(10.6, -6.6)}z`;
		return (
			fill(face, c.skin) +
			inside(
				face,
				line(`M${p(-6, 5)}C${p(-2, 9)} ${p(2, 12.4)} ${p(7.6, 11.6)}`, c.skinShade, 4) +
					line(`M${p(-4, -2)}C${p(2, -5)} ${p(8, -5)} ${p(12, -4)}`, c.skinShade, 2.6)
			) +
			`<ellipse rx="2.100" ry="3" transform="translate(${p(-2.2, 2.4)}) rotate(${tilt - 8})" fill="${c.skin}"/>` +
			line(`M${p(-3, 0.8)}Q${p(-0.9, 1.4)} ${p(-1.8, 4)}`, c.skinDeep, 0.7) +
			fill(cap, c.yellow) +
			inside(
				cap,
				line(`M${p(-12, 2)}C${p(-8, -4)} ${p(0, -7.4)} ${p(11, -8.6)}`, c.yellowDark, 3.2) +
					line(`M${p(-8.6, -9.4)}C${p(-5, -13.4)} ${p(1, -14.4)} ${p(6, -12.6)}`, '#ffe2a3', 1.8) +
					line(`M${p(-3.4, -16)}C${p(-6, -11)} ${p(-6.4, -6)} ${p(-5, 2)}`, c.white, 2.6)
			) +
			line(`M${p(4.4, -2.4)}L${p(-10.6, -3.6)}`, c.ink, 1.3) +
			fill(
				`M${p(12.2, -3.4)}C${p(12.8, -0.8)} ${p(11.8, 1.4)} ${p(9.4, 1.6)}C${p(6.8, 1.8)} ${p(4.6, 0.4)} ${p(4, -1.6)}C${p(4, -3.4)} ${p(6, -4.6)} ${p(8.4, -4.6)}C${p(10.4, -4.6)} ${p(11.8, -4.4)} ${p(12.2, -3.4)}z`,
				c.ink
			) +
			fill(
				`M${p(11.2, -2.8)}C${p(11.4, -1)} ${p(10.6, 0.3)} ${p(9, 0.5)}C${p(7.2, 0.6)} ${p(5.6, -0.4)} ${p(5.2, -1.6)}C${p(5.6, -3)} ${p(7, -3.6)} ${p(8.6, -3.6)}z`,
				c.red
			) +
			line(`M${p(6.6, -2.6)}L${p(8, -1)}`, c.white, 0.9, 'opacity=".8"')
		);
	};
	/** The bare body from hip to neck; she wears a suit, he wears jammers on the legs. */
	const swimBody = (hip, neck, c) => {
		const P = beside(hip, neck);
		const her = !!c.tail;
		const shape = `M${at(P(-0.14, 6))}${flow([
			P(-0.14, 6),
			P(-0.04, 9.8),
			P(0.08, 10.8),
			P(0.22, her ? 9.2 : 9.6),
			P(0.46, 9.8),
			P(0.7, 11.2),
			P(0.88, 10),
			P(1.02, 6),
			P(1.06, 0),
			P(1.02, -5.4),
			P(0.88, -9.4),
			P(0.7, her ? -11.6 : -10.8),
			P(0.5, -9),
			P(0.28, her ? -7.4 : -8.2),
			P(0.06, -8.6),
			P(-0.06, -8),
			P(-0.14, -4)
		])}z`;
		const suit = `M${at(P(-0.3, 14))}L${at(P(0.5, 14))}C${at(P(0.56, 8))} ${at(P(0.7, 7.6))} ${at(P(0.9, 7))}L${at(P(1.02, 5))}L${at(P(1, 1))}C${at(P(0.84, 3))} ${at(P(0.72, 0))} ${at(P(0.78, -6))}C${at(P(0.8, -9))} ${at(P(0.84, -11))} ${at(P(0.86, -14))}L${at(P(-0.3, -14))}z`;
		return (
			fill(shape, c.skin) +
			inside(
				shape,
				line(
					wave([P(-0.1, -8), P(0.2, -8), P(0.5, -8.6), P(0.8, -9.6), P(1, -6)]),
					c.skinShade,
					6
				) +
					// The shoulder blade and the line of the spine muscles.
					fold(P(0.62, 9), P(0.74, 4.6), P(0.9, 5), 1.1, c.skinDeep, 'opacity=".5"') +
					fold(P(0.08, 7.4), P(0.34, 6), P(0.58, 7.4), 1, c.skinShade) +
					fold(P(0.1, 10), P(0.4, 9.8), P(0.72, 10.6), 1, c.skinLight) +
					(her
						? fill(suit, c.kit) +
							inside(
								suit,
								line(
									wave([P(-0.2, -8), P(0.2, -8), P(0.5, -8.8), P(0.76, -10)]),
									c.kitDark,
									7,
									'opacity=".8"'
								) +
									line(wave([P(0.3, 14), P(0.26, 0), P(0.3, -14)]), c.white, 4, flat) +
									line(wave([P(0.37, 14), P(0.33, 0), P(0.37, -14)]), c.yellow, 1.1, flat) +
									fold(P(0, 10), P(0.3, 9), P(0.52, 10), 1.6, c.kitLight, 'opacity=".9"')
							) +
							line(
								`M${at(P(0.5, 14))}C${at(P(0.56, 8))} ${at(P(0.7, 7.6))} ${at(P(0.9, 7))}L${at(P(1.02, 5))}`,
								c.kitDark,
								0.9
							)
						: fold(P(0.6, -9), P(0.68, -5), P(0.82, -5.4), 1, c.skinDeep, 'opacity=".4"') +
							fill(
								`M${at(P(-0.3, 14))}L${at(P(0.2, 14))}Q${at(P(0.17, 0))} ${at(P(0.2, -14))}L${at(P(-0.3, -14))}z`,
								c.kitDark
							) +
							line(wave([P(0.2, 14), P(0.175, 0), P(0.2, -14)]), c.kit, 2.2, flat))
			)
		);
	};
	/** Knee to toes, bare: the foot continues the leg, with the sole up. */
	const shin = (knee, ankle, pitch, c, far) => {
		const K = beside(knee, ankle);
		const [skin, shade, light] = far
			? [c.skinShade, '#e2a981', c.skinShade]
			: [c.skin, c.skinShade, c.skinLight];
		/** A point of the foot, counted from the ankle; x runs to the toes, y to the sole. */
		const f = (x, y) => add(ankle, turn([x, y], pitch));
		const shape = blob([
			K(-0.06, 3.6),
			K(0.1, 5.4),
			K(0.34, 4.7),
			K(0.64, 3.9),
			K(0.9, 3.3),
			f(5, -2.6),
			f(12, -1.4),
			f(18, 0.6),
			f(20.6, 2.6),
			f(18.6, 4.8),
			f(11, 5.4),
			f(4, 6.2),
			f(-3.6, 7),
			f(-6.4, 4.4),
			K(0.9, -3.1),
			K(0.7, -4.4),
			K(0.46, -7.8),
			K(0.26, -8.2),
			K(0.08, -6),
			K(-0.06, -2.6)
		]);
		return (
			fill(shape, skin) +
			inside(
				shape,
				line(
					wave([K(0, -6), K(0.26, -7.2), K(0.5, -5.6), K(0.8, -3), f(-4, 6), f(6, 6.6), f(19, 5)]),
					shade,
					4.4
				) +
					fold(
						K(0.14, -1),
						K(0.34, -1.8),
						K(0.6, -3.6),
						0.9,
						far ? '#c98560' : c.skinDeep,
						'opacity=".45"'
					) +
					line(`M${at(K(0.1, 3.6))}L${at(K(0.8, 1.9))}`, light, 1.2)
			) +
			(far
				? ''
				: line(
						`M${at(f(18.4, 1.6))}L${at(f(15.8, 2.2))}M${at(f(18.2, 3.2))}L${at(f(15.6, 3.4))}`,
						c.skinDeep,
						0.6
					))
		);
	};
	/** A bare leg with pointed toes; he wears jammers to above the knee. */
	const swimLeg = (hip, ankle, pitch, c, far) => {
		const knee = bend(hip, ankle, 44.5, 43.5, 1);
		const T = beside(hip, knee);
		const her = !!c.tail;
		const shape = blob([
			T(-0.16, 7),
			T(0.1, 9),
			T(0.35, 9.4),
			T(0.6, 8.2),
			T(0.84, 6.6),
			T(1, 5.8),
			T(1.08, 3.6),
			T(1.08, -1),
			T(1, -5),
			T(0.84, -5.9),
			T(0.6, -7.6),
			T(0.36, -9.4),
			T(0.14, -10.2),
			T(-0.14, -8)
		]);
		const [skin, shade] = far ? [c.skinShade, '#e2a981'] : [c.skin, c.skinShade];
		const hem = 0.58;
		const cloth = `M${at(T(-0.4, 16))}L${at(T(hem, 16))}L${at(T(hem, -16))}L${at(T(-0.4, -16))}z`;
		const edge = `M${at(T(-0.3, 1))}C${at(T(-0.02, 2))} ${at(T(0.1, -4))} ${at(T(0.02, -16))}L${at(T(-0.5, -16))}L${at(T(-0.5, 2))}z`;
		return (
			shin(knee, ankle, pitch, c, far) +
			fill(shape, skin) +
			inside(
				shape,
				line(wave([T(0, -9), T(0.35, -8), T(0.7, -6), T(1, -4)]), shade, 5.6) +
					fold(T(0.3, 7.6), T(0.6, 7), T(0.9, 4.6), 1.1, far ? shade : c.skinLight) +
					(her
						? fill(edge, far ? c.kitDeep : c.kit)
						: fill(cloth, far ? c.kitDeep : c.kitDark) +
							line(wave([T(0.06, -9.6), T(0.3, -9), T(0.5, -8)]), c.kitDeep, 4.6) +
							fold(T(0, 7), T(0.28, 8.2), T(0.54, 6.8), 1.3, far ? c.kitDark : c.kitLight) +
							line(
								`M${at(T(hem - 0.03, 16))}L${at(T(hem - 0.03, -16))}`,
								far ? c.kitDark : c.kit,
								3,
								flat
							) +
							line(
								`M${at(T(hem - 0.09, 16))}L${at(T(hem - 0.09, -16))}`,
								far ? c.whiteShade : c.white,
								0.9,
								flat
							))
			)
		);
	};
	/** A flat hand with the fingers together, as it cuts the water. */
	const paddle = (wrist, way, c, far) => {
		/** A point of the hand, turned along with it. */
		const f = (x, y) => add(wrist, turn([x, y], way));
		const skin = far ? c.skinShade : c.skin;
		return (
			line(`M${at(f(1.6, -1.6))}L${at(f(6.8, -4.2))}`, skin, 2.2) +
			fill(
				blob([
					f(-1.8, -2.3),
					f(3, -2.9),
					f(8, -2.5),
					f(13, -1.5),
					f(15.4, 0.2),
					f(13, 1.7),
					f(8, 2.6),
					f(3, 2.8),
					f(-1.8, 2.3)
				]),
				skin
			) +
			(far
				? ''
				: line(
						`M${at(f(7.6, -0.9))}L${at(f(13.6, -0.3))}M${at(f(7.6, 0.8))}L${at(f(13, 0.8))}`,
						c.skinDeep,
						0.4
					))
		);
	};
	/**
	 * Where the swimmer's parts are. `near` and `far` are wrists counted from the shoulder, with the way
	 * the elbow bends and the direction of the hand; `kick` are the two ankles counted from the hip.
	 */
	const STROKES = {
		/** Long and quiet: the near arm swings over with a loose hand, the far one glides. */
		easy: {
			near: { to: [25, -23], way: 1, hand: 52 },
			far: { to: [55, 9], way: -1, hand: 6 },
			kick: [
				[-85, 15],
				[-86, 6]
			],
			hip: [0, 8.5],
			look: 76
		},
		/** The near arm pulls with a high elbow, the far one swings over. */
		steady: {
			near: { to: [-2, 43], way: 1, hand: 112 },
			far: { to: [30, -22], way: 1, hand: 44 },
			kick: [
				[-83, 23],
				[-86, 2]
			],
			hip: [0, 8],
			look: 70
		},
		/** All power: the near arm reaches far over the water, the far one pulls, a wide kick. */
		fast: {
			near: { to: [44, -20], way: 1, hand: 34 },
			far: { to: [6, 42], way: 1, hand: 108 },
			kick: [
				[-79, 31],
				[-85, -4]
			],
			hip: [0, 6.5],
			look: 66
		}
	};
	/** Draw a swimmer in the requested pose, with water and clothing around the body. */
	const swimmer = (pose = 'easy', who = 'man') => {
		const c = WHO[who];
		const j = STROKES[pose];
		const { hip } = j;
		const neck = [50, 1.5];
		const shoulder = [45, 1.5];
		const skull = [69.5, 3.5];
		/** One arm with its flat hand. */
		const reach = ({ to, way, hand }, far) => {
			const wrist = add(shoulder, to);
			return (
				paddle(wrist, hand, c, far) +
				F.arm(shoulder, wrist, c, far, { way, one: 30, two: 27, bare: true, watch: !far })
			);
		};
		/** One leg with the toes pointed. */
		const kick = ([x, y], far) => swimLeg(hip, add(hip, [x, y]), 158 - y * 0.5, c, far);
		return `<g>${reach(j.far, true)}${kick(j.kick[1], true)}${F.neckOf(neck, skull, c)}${swimBody(hip, neck, c)}${kick(j.kick[0], false)}${swimHead(skull, j.look, c)}${reach(j.near, false)}</g>`;
	};
	/** Done: upright in the water, the goggles still on and both arms up. */
	const swimDone = (who = 'man') => {
		const c = WHO[who];
		const [hip, neck] = [
			[30, 36],
			[35, -13]
		];
		const shoulder = [33.5, -8];
		const skull = [39.5, -32];
		/** An arm in the air, with an open hand. */
		const up = (to, way, hand, far) =>
			F.hand(add(shoulder, to), hand, c, far, { open: true }) +
			F.arm(shoulder, add(shoulder, to), c, far, {
				way,
				one: 30,
				two: 27,
				bare: true,
				watch: !far
			});
		return `<g>${up([-25, -49], 1, -114, true)}${swimLeg(hip, [14, 118], 60, c, true)}${F.neckOf(neck, skull, c)}${swimHead(skull, -10, c)}${swimBody(hip, neck, c)}${swimLeg(hip, [42, 120], 48, c, false)}${up([41, -36], -1, -42, false)}</g>`;
	};

	/** Waiting: upright in the water, the arms make small circles to stay up. */
	const swimWait = (who = 'man') => {
		const c = WHO[who];
		const [hip, neck] = [
			[32, 37],
			[35, -12]
		];
		const shoulder = [33.5, -7];
		const skull = [38.5, -31];
		/** An arm to the side, just under the water, with a flat hand. */
		const out = (to, way, hand, far) =>
			paddle(add(shoulder, to), hand, c, far) +
			F.arm(shoulder, add(shoulder, to), c, far, {
				way,
				one: 30,
				two: 27,
				bare: true,
				watch: !far
			});
		return `<g>${out([-42, 24], 1, 168, true)}${swimLeg(hip, [10, 112], 62, c, true)}${F.neckOf(neck, skull, c)}${swimHead(skull, 2, c)}${swimBody(hip, neck, c)}${swimLeg(hip, [50, 114], 40, c, false)}${out([45, 20], -1, 14, false)}</g>`;
	};

	/* ---- the rower ---- */
	/** How far something beside the boat moves down the picture, per centimetre. */
	const DEEP = 0.15;
	const SEA = 21;
	/** Where the oar turns: along the boat, above the seat and beside the keel. */
	const PIN = { x: 80, y: -19, side: 79 };
	const OAR = { inside: 88, outside: 198 };
	/** Drawn looking to the right; `rower` turns it around. Hands and hips move, the feet stay. */
	const STROKE = {
		/** Shins upright, arms long: the blades go in. */
		catch: { hip: 50, lean: 60, reach: 20, look: 2, round: 1.3, wet: true },
		/** The legs push: this is the work. */
		drive: { hip: 25, lean: 84, reach: 13, look: -2, round: 0.7, wet: true },
		/** Leaning back a little, the handles at the ribs, the blades out of the water. */
		finish: { hip: 6, lean: 108, hand: [20, -28], look: -6, round: 0.5, wet: false },
		/** Sliding forward again with loose arms; an easy day. */
		easy: { hip: 18, lean: 72, reach: 21, look: 0, round: 0.7, wet: false },
		/** Waiting: the handles rest in the lap and the blades lie flat on the water. */
		wait: { hip: 16, lean: 90, hand: [58, -21], look: -2, round: 0.6, wet: false },
		/** Over the line: the handles are in the lap and both arms are up. */
		won: { hip: 14, lean: 99, hand: [58, -21], look: -12, round: 0.3, wet: false, up: true }
	};
	/** One oar: the handle in the hand, over the pin, with the blade far out beside the boat. */
	const oar = (hand, c, far, wet) => {
		const s = far ? -1 : 1;
		const turnOut = Math.asin(P.clamp((hand[0] - PIN.x) / OAR.inside, -0.95, 0.95));
		const pin = [PIN.x, PIN.y + s * PIN.side * DEEP];
		const deep = s * (PIN.side + Math.cos(turnOut) * OAR.outside);
		const end = [PIN.x - Math.sin(turnOut) * OAR.outside, (wet ? SEA + 3 : SEA - 13) + deep * DEEP];
		const start = mix(pin, end, 0.05);
		const neck = mix(pin, end, 0.76);
		const A = beside(neck, end);
		const long = Math.hypot(...sub(end, neck));
		/** The blade looks narrow when it points at you. */
		const wide = 7 + 5 * Math.abs(Math.sin(turnOut));
		const shape = `M${at(A(0, 1))}C${at(A(0.2, 1.4))} ${at(A(0.3, wide * 0.66))} ${at(A(0.5, wide * 0.8))}L${at(A(1, wide))}Q${at(A(1 + 4 / long, 0))} ${at(A(1, -wide * 0.72))}L${at(A(0.46, -wide * 0.6))}C${at(A(0.3, -wide * 0.5))} ${at(A(0.2, -1.4))} ${at(A(0, -1))}z`;
		return {
			end,
			pin,
			art:
				line(`M${at(hand)}L${at(neck)}`, far ? c.carbonLight : c.carbon, far ? 2.2 : 2.9) +
				(far ? '' : line(`M${at(mix(hand, pin, 0.3))}L${at(neck)}`, c.carbonLight, 0.8)) +
				line(`M${at(hand)}L${at(mix(hand, pin, 0.2))}`, far ? c.redDark : c.red, far ? 3 : 3.8) +
				line(`M${at(mix(pin, hand, 0.06))}L${at(start)}`, c.white, far ? 3.4 : 4.4, flat) +
				fill(shape, far ? c.redDark : c.red) +
				inside(
					shape,
					line(`M${at(A(0.62, 20))}L${at(A(0.62, -20))}`, c.white, long * 0.14, flat) +
						line(`M${at(A(0.1, -0.6))}L${at(A(1, -1.4))}`, far ? '#8f2419' : c.redDark, 1.5)
				)
		};
	};
	/** A hand around the handle, seen from its back. */
	const grip = ([x, y], c, far) => {
		/** A point of the hand, counted from the handle. */
		const p = (a, b) => at([x + a, y + b]);
		const skin = far ? c.skinShade : c.skin;
		return (
			fill(
				`M${p(-7, -2.6)}C${p(-4, -4.6)} ${p(0.6, -4.8)} ${p(3, -3)}C${p(4.6, -1.6)} ${p(4.4, 1.6)} ${p(3, 2.8)}C${p(1, 4.2)} ${p(-2.4, 3.8)} ${p(-4, 2.4)}L${p(-7, 2.2)}z`,
				skin
			) +
			(far
				? ''
				: line(
						`M${p(0.4, -3.4)}C${p(1.6, -1.6)} ${p(1.4, 1)} ${p(0.4, 2.8)}M${p(-1.9, -3.2)}C${p(-0.8, -1.4)} ${p(-1, 1)} ${p(-1.9, 2.6)}`,
						c.skinDeep,
						0.5
					))
		);
	};
	/** The boat: a slim hull with a white line, the rail of the seat, the foot board and the wing. */
	const shell = (c, long) => {
		const [back, front] = [-long * 0.5 + 40, long * 0.5 + 40];
		/** Return the water surface height above the swimmer at this horizontal position. */
		const top = (x) => {
			const u = (x - 40) / (long / 2);
			return 12 + 5.5 * u * u;
		};
		const hull = `M${n(back)} 18.500C${n(back + 90)} 15 ${n(-70)} 12.600 -46 11.400L-34 7.600H120L134 11.400C${n(170)} 12.400 ${n(front - 90)} 15 ${n(front)} 18.500C${n(front - 110)} 23.600 ${n(190)} 25.400 40 25.600C${n(-110)} 25.400 ${n(back + 110)} 23.600 ${n(back)} 18.500z`;
		return {
			behind:
				// The far half of the wing.
				line(`M62 7L${n(PIN.x)} ${n(PIN.y - PIN.side * DEEP)}L100 7`, c.metalDark, 2.2) +
				line(`M-32 7.400H118`, c.carbonLight, 2),
			hull:
				fill(hull, c.red) +
				inside(
					hull,
					fill(`M${n(back - 9)} 21H${n(front + 9)}V40H${n(back - 9)}z`, c.redDark) +
						line(
							`M${n(back)} 17.600C${n(back + 100)} 15.800 -80 14.900 40 14.900S${n(front - 100)} 15.800 ${n(front)} 17.600`,
							c.white,
							1.8
						) +
						line(
							`M${n(back + 20)} 16.400C${n(back + 100)} 14 -70 12.800 -46 12L-34 8.600H120L134 12C170 12.800 ${n(front - 90)} 14.400 ${n(front - 20)} 16.400`,
							c.redLight,
							1.1
						)
				) +
				fill('M-46 11.400L-34 7.600H120L134 11.400z', c.ink, 'opacity=".28"') +
				dot([front - 1, 18.5], 2.6, c.white) +
				line(`M${n(back + 34)} ${n(top(back + 34))}v-7`, c.metalDark, 1),
			near:
				// The near half of the wing, over the hull, with the gate around the oar.
				line(
					`M58 10L${n(PIN.x)} ${n(PIN.y + PIN.side * DEEP + 4)}L104 10M${n(PIN.x)} ${n(PIN.y + PIN.side * DEEP + 4)}L80 11`,
					c.metalDark,
					3
				) +
				line(`M58 9.400L${n(PIN.x)} ${n(PIN.y + PIN.side * DEEP + 3.4)}L104 9.400`, c.metal, 1) +
				`<rect x="${n(PIN.x - 2.6)}" y="${n(PIN.y + PIN.side * DEEP - 4)}" width="5.200" height="8.600" rx="1.400" fill="${c.ink}"/>`
		};
	};
	/** Where the parts are, still looking to the right. */
	const rowJoints = (pose) => {
		const s = STROKE[pose];
		const hip = [s.hip, -7];
		const neck = add(hip, turn([50, 0], -s.lean));
		const shoulder = add(neck, turn([-6, 3], -s.lean));
		return {
			...s,
			// A straight arm points down by `reach` degrees; only at the finish the elbows bend.
			hand: s.hand ?? add(add(shoulder, turn([56.6, 0], s.reach)), [6.4, 0.2]),
			hip,
			neck,
			shoulder,
			skull: add(neck, turn([19, 0], -72 - (s.lean - 80) * 0.25)),
			foot: [91, -1]
		};
	};
	/** The rower without the boat. Both hands hold a handle, the near one a little lower. */
	const person = (j, c, hands, wear = 'cap') => {
		const pitch = -46;
		/** An arm to its handle. */
		const pull = (to, far) => {
			if (j.up) {
				const way = far ? [-22, -51] : [24, -50];
				return (
					F.hand(add(j.shoulder, way), far ? -112 : -66, c, far, { open: true }) +
					F.arm(j.shoulder, add(j.shoulder, way), c, far, {
						way: far ? 1 : -1,
						one: 30,
						two: 27,
						bare: true,
						watch: !far
					})
				);
			}
			const from = add(j.shoulder, far ? [2.5, -0.5] : [0, 0]);
			const wrist = add(to, [-6.4, -0.2]);
			return (
				F.arm(from, wrist, c, far, { way: -1, one: 30, two: 27, bare: true, watch: !far }) +
				grip(to, c, far)
			);
		};
		return {
			far: pull(hands.far, true),
			farLeg: F.leg(j.hip, add(j.foot, [2, -1]), pitch, c, true),
			body:
				F.neckOf(j.neck, j.skull, c) +
				F.head(j.skull, j.look, c, wear) +
				F.torso(add(j.hip, turn([5, 0], -j.lean)), j.neck, c, { round: j.round, run: true }) +
				F.seat(j.hip, c) +
				F.leg(j.hip, j.foot, pitch, c, false),
			near: pull(hands.near, false)
		};
	};
	/** The seat on its rail and the board under the feet. */
	const inBoat = (j, c) =>
		`<rect x="${n(j.hip[0] - 13)}" y="2.600" width="24" height="3" rx="1.500" fill="${c.carbon}"/>` +
		dot([j.hip[0] - 7, 6.6], 1.7, c.metal) +
		dot([j.hip[0] + 5, 6.6], 1.7, c.metal) +
		line('M94 8L112 -20', c.carbon, 3) +
		line('M95 6.600L112 -19', c.carbonLight, 0.9);
	/** Looks the other way. */
	const turned = (art) => `<g transform="matrix(-1 0 0 1 100 0)">${art}</g>`;
	/** From the drawing that looks right to the picture that looks left. */
	const across = ([x, y]) => [100 - x, y];
	/** Draw a rower and boat in a stroke pose, optionally without oars or person. */
	const rower = (pose = 'drive', who = 'man', { long = 620, oars = true, empty = false } = {}) => {
		const c = WHO[who];
		if (empty) {
			// Nobody came: the boat lies still, its handles together and its blades flat on the water.
			const hold = [
				[62, -19],
				[60, -15]
			];
			const b = shell(c, long);
			return turned(
				oar(hold[0], c, true, true).art +
					b.behind +
					b.hull +
					inBoat(rowJoints('easy'), c) +
					b.near +
					oar(hold[1], c, false, true).art
			);
		}
		const j = rowJoints(pose);
		const hands = { far: add(j.hand, [1, -3.4]), near: j.hand };
		const [far, near] = [oar(hands.far, c, true, j.wet), oar(hands.near, c, false, j.wet)];
		const p = person(j, c, hands);
		const b = shell(c, long);
		// Without the oars it is what the water mirrors.
		if (!oars) return turned(b.hull + inBoat(j, c) + p.body + p.near);
		return `<g>${turned(far.art + b.behind + p.farLeg + p.far + b.hull + inBoat(j, c) + p.body + b.near + near.art + p.near)}</g>`;
	};
	/** The rowing machine: a flywheel in its cage, a rail for the seat, a chain and a small screen. */
	const machine = (pose = 'drive', who = 'man', { screen = '#8fe3c8' } = {}) => {
		const c = WHO[who];
		const j = rowJoints(pose);
		const p = person(j, c, { far: add(j.hand, [1, -1]), near: j.hand }, 'hair');
		const wheel = [136, -8];
		const [hx, hy] = j.hand;
		const back =
			line('M-44 9L-50 33M-58 33.500H-42', c.carbon, 3.4) +
			line('M126 12L120 33M148 12L156 33M114 33.500H162', c.carbon, 3.6) +
			line(`M${n(hx)} ${n(hy)}L119 -24`, c.metalDark, 1.1) +
			line('M128 -28L112 -70', c.carbon, 3.4) +
			`<g transform="rotate(-14 110 -76)"><rect x="99" y="-88" width="8" height="22" rx="2" fill="${c.carbon}"/><rect x="97.400" y="-86" width="3" height="18" rx="1" fill="${screen}"/></g>`;
		const front =
			line('M-54 9.500L112 5.500', c.metalDark, 6.4, flat) +
			line('M-54 8L112 4', c.metal, 2.4, flat) +
			line('M-54 9.500h3', c.carbon, 7.4, flat) +
			dot(wheel, 27, c.carbon) +
			ring(wheel, 23.5, 1.5, c.carbonLight) +
			ring(wheel, 18.5, 1.1, c.carbonLight) +
			ring(wheel, 13.5, 1.1, c.carbonLight) +
			line(
				[0, 30, 60, 90, 120, 150]
					.map((d) => `M${at(add(wheel, turn([24, 0], d)))}L${at(add(wheel, turn([-24, 0], d)))}`)
					.join(''),
				c.carbonLight,
				0.9
			) +
			dot(wheel, 5.6, c.red) +
			dot(wheel, 2.2, c.white) +
			line('M92 9L112 -20', c.carbon, 4.4) +
			line('M93.500 8L112 -18.500', c.carbonLight, 1.1);
		const seat = `<rect x="${n(j.hip[0] - 13)}" y="1.600" width="25" height="3.600" rx="1.800" fill="${c.carbon}"/>`;
		const handle = line(`M${n(hx - 0.5)} ${n(hy - 4)}L${n(hx + 0.5)} ${n(hy + 4)}`, c.ink, 3);
		return turned(back + p.farLeg + p.far + front + seat + p.body + handle + p.near);
	};
	/** Where the blades and the head are in the picture, for splashes and for the balloon. */
	const rowSpots = (pose) => {
		const j = rowJoints(pose);
		const c = WHO.man;
		return {
			near: across(oar(j.hand, c, false, j.wet).end),
			far: across(oar(add(j.hand, [1, -3.4]), c, true, j.wet).end),
			skull: across(j.skull),
			wet: j.wet
		};
	};
	return {
		swimmer,
		swimDone,
		swimWait,
		rower,
		machine,
		rowSpots,
		STROKES,
		STROKE,
		swimHead,
		swimBody,
		swimLeg,
		SEA,
		turned
	};
})();
