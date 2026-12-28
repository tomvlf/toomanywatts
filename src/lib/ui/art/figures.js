// SPDX-License-Identifier: Apache-2.0
// The people and the bike of home prototype 16, drawn in detail. Everything hangs on joints, so one
// drawing takes every pose. Units are centimetres of a real bike, as in drawings.js: the hubs lie on
// y = 0, the ground on y = 34, the rear hub on x = 0 and the front hub on x = 99. Faces stay empty,
// as on the Athlete page.
// Copied from docs/prototypes/home/figures.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
export const F = (() => {
	const { add, sub, mul, unit, side, mix, turn, blob, bend, fill, line, n, at, id } = D;
	/** Draws only inside a shape. */
	const inside = (shape, drawing) => {
		const name = id('cut');
		return `<clipPath id="${name}"><path d="${shape}"/></clipPath><g clip-path="url(#${name})">${drawing}</g>`;
	};
	/** Points beside a bone: a share of its length, then centimetres to its front (or its top). */
	const beside = (a, b) => {
		const s = unit(side(sub(b, a)));
		return (t, v) => add(mix(a, b, t), mul(s, v));
	};
	/** A smooth open line on through points, to go on after a first one. */
	const flow = (points) => {
		let d = '';
		for (let i = 0; i < points.length - 1; i++) {
			const [b, c] = [points[i], points[i + 1]];
			const [a, e] = [points[i - 1] ?? b, points[i + 2] ?? c];
			d += `C${at(add(b, mul(sub(c, a), 1 / 6)))} ${at(sub(c, mul(sub(e, b), 1 / 6)))} ${at(c)}`;
		}
		return d;
	};
	/** A smooth line through points. */
	const wave = (points) => `M${at(points[0])}${flow(points)}`;
	/** A leaf from a over b to c, thin at both ends. */
	const leaf = (a, b, c, wide) => {
		const s = mul(unit(side(sub(c, a))), wide);
		return `M${at(a)}Q${at(add(b, s))} ${at(c)}Q${at(sub(b, s))} ${at(a)}z`;
	};
	/** A fold in cloth or a line of muscle. */
	const fold = (a, b, c, wide, color, more = '') => fill(leaf(a, b, c, wide), color, more);
	/** A sleeve or a sock: smooth sides, straight ends. */
	const cuffed = (one, two) => `M${at(one[0])}${flow(one)}L${at(two[0])}${flow(two)}z`;
	const flat = 'stroke-linecap="butt"';
	/** A filled circle. */
	const dot = ([x, y], r, color, more = '') =>
		`<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${color}" ${more}/>`;
	/** The outline of a circle. */
	const ring = ([x, y], r, w, color, more = '') =>
		`<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}" ${more}/>`;

	const SHARED = {
		skin: '#fbdcc0',
		skinLight: '#ffeddc',
		skinShade: '#efbf9b',
		skinDeep: '#d9976f',
		white: '#ffffff',
		whiteShade: '#cfdedd',
		red: '#f0533f',
		redLight: '#ff8671',
		redDark: '#bb3527',
		yellow: '#fbb13c',
		yellowDark: '#dd8a1c',
		metal: '#d5dedf',
		metalDark: '#8b9da1',
		carbon: '#182a2f',
		carbonLight: '#48606a',
		rim: '#2f464e',
		tan: '#dfa869',
		drink: '#1477d4',
		foam: '#5db1ff'
	};
	/** The man and the woman of the Athlete page, in their own kit. */
	const WHO = {
		man: {
			...SHARED,
			kit: '#1d8388',
			kitLight: '#3aa9a9',
			kitDark: '#0f565f',
			kitDeep: '#093d45',
			ink: '#0d3338',
			hair: '#3a2e2a',
			hairLight: '#66534a'
		},
		woman: {
			...SHARED,
			kit: '#6a56c8',
			kitLight: '#9180e8',
			kitDark: '#46319d',
			kitDeep: '#321f7c',
			ink: '#24164f',
			hair: '#3b2a4a',
			hairLight: '#6b5180',
			tail: true
		}
	};

	/* Others on the road, each in a kit and on a frame of their own. */
	Object.assign(WHO, {
		gold: {
			...WHO.man,
			kit: '#f2b02e',
			kitLight: '#ffd06b',
			kitDark: '#3a3140',
			kitDeep: '#261f2b',
			ink: '#261f2b',
			red: '#2f7fd0',
			redLight: '#74b3ee',
			redDark: '#1f5c9c',
			yellow: '#ffffff',
			yellowDark: '#d8dfe6'
		},
		rose: {
			...WHO.woman,
			kit: '#e8568a',
			kitLight: '#ff8fb4',
			kitDark: '#8d2456',
			kitDeep: '#651640',
			ink: '#3d0d28',
			red: '#f7f3ea',
			redLight: '#ffffff',
			redDark: '#cfc6b4'
		},
		sky: {
			...WHO.man,
			skin: '#b98058',
			skinLight: '#d09a72',
			skinShade: '#a06a45',
			skinDeep: '#7d4c2e',
			kit: '#3f8fd6',
			kitLight: '#7dbcf2',
			kitDark: '#1c4f86',
			kitDeep: '#123a66',
			ink: '#0c2540',
			red: '#3bb58a',
			redLight: '#7ddcb9',
			redDark: '#22805f',
			hair: '#1f1713'
		}
	});

	/* ---- the bike ---- */
	const REAR = [0, 0];
	const FRONT = [99, 0];
	const CRANK = [41, 7];

	/** One wheel: tire, rim, spokes and, at the back, the gears. */
	const wheel = (mid, c, rear) => {
		const [x, y] = mid;
		/** A point at angle `a` and distance `r` from the hub. */
		const ray = (a, r) => `${n(x + Math.cos(a) * r)} ${n(y + Math.sin(a) * r)}`;
		let spokes = '';
		for (let i = 0; i < 24; i++) {
			const a = (i / 24) * Math.PI * 2;
			spokes += `M${ray(a + (i % 2 ? 1.2 : -1.2), 2.7)}L${ray(a, 27)}`;
		}
		return `${dot(mid, 27, '#fff', 'opacity=".16"')}<g transform="translate(${x} ${y})"><g class="roll"><g transform="translate(${-x} ${-y})">${line(spokes, c.carbonLight, 0.42)}${ring(mid, 28.5, 3.6, c.rim)}${ring(mid, 28.5, 1.7, c.white, `stroke-dasharray="15 44.700 7 112.300" opacity=".92" ${flat}`)}${line(`M${ray(1.7, 25.4)}L${ray(1.7, 22.6)}`, c.metal, 0.8)}</g></g></g>${ring(mid, 30.9, 1.5, c.tan)}${ring(mid, 32.3, 2.5, c.carbon)}${line(`M${ray(-2.5, 32.9)}A32.900 32.900 0 0 1 ${ray(-1.2, 32.9)}`, '#fff', 0.7, 'opacity=".38"')}${line(`M${ray(-2.7, 29.2)}A29.200 29.200 0 0 1 ${ray(-1.7, 29.2)}`, '#fff', 0.8, 'opacity=".3"')}${ring(mid, 7, 1.7, c.metalDark, `stroke-dasharray="2 .8" ${flat}`)}${line(`M${ray(0.3, 7)}L${ray(0.3 + Math.PI, 7)}M${ray(1.35, 7)}L${ray(1.35 + Math.PI, 7)}M${ray(2.4, 7)}L${ray(2.4 + Math.PI, 7)}`, c.metalDark, 0.8)}${
			rear
				? dot(mid, 5.6, c.metalDark) +
					ring(mid, 4.9, 0.5, c.metal) +
					ring(mid, 3.8, 0.5, c.metal) +
					ring(mid, 2.7, 0.5, c.metal)
				: ''
		}${dot(mid, 2.5, c.carbon)}${dot(mid, 1, c.metal)}`;
	};
	/** A frame tube with a lit upper side and a shaded lower one. */
	const tube = (a, b, ra, rb, c) => {
		const p = beside(a, b);
		/** One long stripe on the tube, between two shares of its thickness. */
		const strip = (top, low, color, more) =>
			fill(
				`M${at(p(0, ra * top))}L${at(p(1, rb * top))}L${at(p(1, rb * low))}L${at(p(0, ra * low))}z`,
				color,
				more
			);
		return (
			line(`M${at(a)}L${at(b)}`, c.frame ?? c.red, Math.min(ra, rb) * 1.9) +
			strip(1, -1, c.frame ?? c.red) +
			strip(-0.25, -1, c.frameDark ?? c.redDark) +
			strip(0.72, 0.34, c.frameLight ?? c.redLight)
		);
	};
	/** A bottle standing on [x, y], leaning over by some degrees; `full` runs from 0 to 1. */
	const BOTTLE =
		'M-3.500 0C-4 0 -4.200 -.4 -4.200 -1V-9.200C-4.200 -10.300 -3.400 -10.500 -3.400 -11.400C-3.400 -12.300 -4.200 -12.500 -4.200 -13.600V-15.200C-4.200 -16.900 -3 -17.200 -2.600 -18H2.600C3 -17.200 4.200 -16.900 4.200 -15.200V-13.600C4.200 -12.500 3.400 -12.300 3.400 -11.400C3.400 -10.500 4.200 -10.300 4.200 -9.200V-1C4.200 -.4 4 0 3.500 0z';
	/** The bottle on its foot, leaning over by some degrees; `full` runs from 0 to 1. */
	const bottle = ([x, y], lean, full, c, k = 1) =>
		`<g transform="translate(${n(x)} ${n(y)}) rotate(${lean}) scale(${k})">${fill('M-2.900 -18.200V-20.300C-2.900 -21 -2.400 -21.300 -1.900 -21.300H1.900C2.400 -21.300 2.900 -21 2.900 -20.300V-18.200z', c.ink)}${fill('M-1.200 -21.300V-23C-1.200 -23.700 1.200 -23.700 1.200 -23V-21.300z', c.yellow)}${fill(BOTTLE, '#f4fbff')}${inside(
			BOTTLE,
			`<g transform="translate(0 ${n(-1 - 15.5 * full)}) rotate(${-lean})">${`<rect x="-24" y="0" width="48" height="48" fill="${c.drink}"/><rect x="-24" y="0" width="48" height="1.100" fill="${c.foam}"/>`}</g><rect x="1.600" y="-19" width="4" height="20" fill="#0d3338" opacity=".13"/><rect x="-3.200" y="-17" width="1.200" height="15" rx=".6" fill="#fff" opacity=".75"/>`
		)}</g>`;

	/** The bike in layers: what lies behind the rider, the bike itself and the near crank. */
	const bike = (c, { crank = 38, water = 0.5, lamp = false } = {}) => {
		/** Where the pedal is when the crank stands at this angle. */
		const pedalAt = (angle) => add(CRANK, turn([17.2, 0], angle));
		/** One crank, from the axle to the pedal. */
		const arm = (angle, near) => {
			const p = beside(CRANK, pedalAt(angle));
			return (
				fill(
					`M${at(p(-0.1, 2))}L${at(p(1.03, 1.3))}L${at(p(1.03, -1.3))}L${at(p(-0.1, -2))}z`,
					near ? c.carbon : c.carbonLight
				) + (near ? line(`M${at(p(0.12, 0.7))}L${at(p(0.9, 0.4))}`, c.metalDark, 0.6) : '')
			);
		};
		/** One pedal, always level. */
		const pedal = (angle, near) => {
			const [x, y] = pedalAt(angle);
			return `<rect x="${n(x - 4.6)}" y="${n(y - 1.3)}" width="9.200" height="2.700" rx="1.200" fill="${near ? c.carbon : c.carbonLight}"/>${dot([x, y], 0.8, c.metal)}`;
		};
		/** One side of the bars with its hood and brake lever. */
		const bars = (dx, dy, near) =>
			`<g transform="translate(${dx} ${dy})">${line('M102.800 -57C105.300 -52.400 105 -46.600 102.400 -42.400', near ? c.metalDark : c.carbonLight, 1.7)}${line('M89.400 -52.300L96.600 -52.900C102.600 -52.700 103.800 -45.800 99.800 -41.200C97.600 -38.600 93.600 -38.100 88.200 -38.300', near ? c.carbon : c.carbonLight, 3)}${near ? line('M91.200 -53.400L92 -51.300M93.900 -53.700L94.700 -51.500M100.600 -49.900L103.100 -49.300M100.200 -46.500L102.600 -45.200M98.600 -42.300L100.300 -40.200M95.300 -39.700L96.100 -37.200M91.700 -39.700L91.900 -37.100', c.carbonLight, 0.6) + ring([88.3, -38.3], 1, 0.7, c.metal) : ''}${fill('M94.400 -53.600C96.600 -56.200 99.300 -57.400 100.800 -60.200C101.800 -62.100 105 -61.300 104.800 -58.600C104.600 -55.200 103 -52.600 100.500 -50.800C98.400 -51.100 96 -51.900 94.400 -53.600z', near ? c.ink : c.carbonLight)}${near ? line('M97.600 -54.800C99.600 -56 101.300 -57.300 102.400 -59.400', c.carbonLight, 0.7) : ''}</g>`;
		/** A bottle cage on the frame. */
		const cage = (a, lean) =>
			`<g transform="translate(${at(a)}) rotate(${lean})">${line('M4.600 -1.500V-14M4.600 -11.200C1 -12.200 -2 -11.600 -4.600 -12.400M4.600 -3C1 -4 -2 -3.200 -4.600 -4.600M-4.600 -4.600L-4.400 -.200C-2 .700 2 .700 4.600 -.500', c.ink, 0.9)}</g>`;
		return {
			pedal: pedalAt,
			behind: bars(1.9, -1.2, false) + arm(crank + 180, false) + pedal(crank + 180, false),
			wheels: wheel(REAR, c, true) + wheel(FRONT, c, false),
			body:
				// Stays and fork.
				tube([1, -0.6], [30.2, -36], 0.9, 1.1, c) +
				tube([0.4, 0.4], [39, 8], 1.2, 1.9, c) +
				fill(
					'M81.200 -36C84.400 -23 90 -10.400 97.800 1.200C98.800 2 100.600 1 100.300 -.800C94.200 -11 89.600 -23 87 -36.600z',
					c.red
				) +
				fill(
					'M81.200 -36C84.400 -23 90 -10.400 97.800 1.200L98.600 .500C91.600 -10.600 86.200 -23 83 -36z',
					c.redDark
				) +
				line('M85.400 -34C88 -23 92.400 -12.400 97.400 -3.600', c.redLight, 0.8) +
				fill(
					'M94.700 -5.400C96.800 -7 99.400 -6.500 100 -4.600L99.600 -1.600L96.600 -1.300z',
					c.carbon
				) +
				// Tubes.
				tube([41, 7], [27.2, -45.6], 2.1, 1.9, c) +
				tube([40.6, 5.6], [81.6, -39], 3.1, 2.8, c) +
				tube([27.4, -42.6], [80, -45.4], 1.9, 2.1, c) +
				tube([84, -34.4], [79.4, -49], 2.7, 2.6, c) +
				// The maker's mark on the down tube, and the head badge.
				`<g transform="translate(66.800 -21.600) rotate(-47.300)">${line('M0 -1.500H3M1.500 -1.500V1.700M5 1.700V-1.500L6.700 .900L8.400 -1.500V1.700M10.200 -1.500L11.200 1.700L12.400 -.600L13.600 1.700L14.600 -1.500', c.white, 0.8)}</g>` +
				dot([81.7, -41.8], 1.2, c.white) +
				dot(CRANK, 3.6, c.redDark) +
				// Two bottles.
				bottle([57.6, -5.4], 42.4, water, c, 1.02) +
				cage([57.6, -5.4], 42.4) +
				bottle([42.3, -11.6], -14.6, water, c, 0.94) +
				cage([42.3, -11.6], -14.6) +
				// Seat post, saddle and its bag.
				tube([27.2, -45], [21.6, -60.4], 1.5, 1.4, {
					frame: c.carbon,
					frameDark: c.carbon,
					frameLight: c.carbonLight
				}) +
				line('M24.500 -46.600L30 -47.400', c.carbon, 1.8) +
				line('M10 -61C13 -57.800 25 -57.800 30.500 -62', c.metalDark, 0.9) +
				fill('M17.800 -60.600H24.600L23.800 -57.400H18.800z', c.carbon) +
				fill(
					'M3.200 -60.400C6 -61.800 12 -60.900 15.200 -58.900C15.600 -55 14 -51.600 10.600 -51.200C6.200 -50.800 2.600 -55 3.200 -60.400z',
					c.kitDark
				) +
				line('M3.600 -57.600C7 -58.300 11 -57.900 15 -56.200', c.kitLight, 0.7) +
				line('M8.800 -60.900C9.600 -57.600 9.300 -54 8.200 -51.500', c.ink, 1.1) +
				`<rect x="1.800" y="-57.400" width="2" height="4.200" rx=".9" fill="${lamp ? '#ff2b1c' : c.red}"/>` +
				fill(
					'M5.600 -66C7.400 -68.100 12.600 -67.800 17 -66.300C22 -64.900 28 -65.300 34.200 -65.500C37 -65.500 37.300 -62.900 35 -62.500C29 -61.600 24.600 -61.900 20.400 -60.800C15 -59.400 10 -59.600 7.200 -61.200C5 -62.500 4.400 -64.500 5.600 -66z',
					c.carbon
				) +
				line(
					'M8 -66.200C13 -66.700 17 -64.700 22 -64.300C26 -64 30 -64.300 34 -64.300',
					c.carbonLight,
					0.8
				) +
				// Stem, spacers, hose and computer.
				tube([79.7, -50.3], [89.4, -52.4], 1.9, 1.7, {
					frame: c.carbon,
					frameDark: c.carbon,
					frameLight: c.carbonLight
				}) +
				line('M77.600 -48.900L82.200 -50.400', c.metalDark, 0.8) +
				line('M91.600 -50.600C96.600 -46.600 91 -41.600 84.800 -42.600', c.ink, 0.7) +
				line('M90 -53.700L93.400 -57', c.carbon, 1.1) +
				`<rect x="91" y="-58.800" width="8.600" height="2.200" rx="1" transform="rotate(-10 95 -57)" fill="${c.ink}"/>` +
				(lamp
					? `<rect x="99.500" y="-48.500" width="7" height="5" rx="1.600" fill="${c.ink}"/><rect x="105" y="-48" width="2.200" height="4" rx=".8" fill="#fff6cf"/>`
					: '') +
				bars(0, 0, true),
			drive:
				// Chain and gears.
				line(
					'M41 16.300L7.600 17.600C5.600 17.500 4.600 15.900 5.200 14.200L6.600 9.600C6.900 7.600 5.400 6.200 3.600 5.600',
					c.metalDark,
					1.3
				) +
				line('M41 -2.400L.400 -5.300', c.metalDark, 1.3) +
				line(
					'M41 16.300L7.600 17.600M41 -2.400L.400 -5.300',
					c.carbon,
					0.7,
					'stroke-dasharray="1.100 1"'
				) +
				fill(
					'M2.400 1.600L6.600 6.300L8.600 16.300C8.200 18.600 5 18.600 4.600 16.300L3.800 7.600L.800 3.600z',
					c.carbon
				) +
				dot([5.2, 8], 1.7, c.carbon) +
				dot([5.2, 8], 0.7, c.metal) +
				dot([6.7, 16], 1.8, c.carbon) +
				dot([6.7, 16], 0.7, c.metal) +
				ring(CRANK, 8.9, 1.7, c.carbon) +
				ring(CRANK, 9.8, 0.6, c.carbon, 'stroke-dasharray=".9 .700"') +
				ring(CRANK, 6.6, 0.9, c.metalDark) +
				line(
					[20, 110, 200, 290]
						.map((a) => `M${at(CRANK)}L${at(add(CRANK, turn([7.6, 0], crank + a)))}`)
						.join(''),
					c.carbon,
					2.1
				),
			near:
				arm(crank, true) + dot(CRANK, 2.5, c.carbon) + dot(CRANK, 1.1, c.metal) + pedal(crank, true)
		};
	};

	/* ---- the body ---- */
	/** A cycling shoe on its ankle; x runs to the toes, y to the sole. */
	const rideShoe = (ankle, pitch, c, far) => {
		/** A point of the shoe, turned along with it. */
		const f = (x, y) => at(add(ankle, turn([x, y], pitch)));
		const upper = `M${f(-5.4, -1)}C${f(-6.4, 2.6)} ${f(-7.6, 6)} ${f(-6.8, 10.6)}C${f(-3, 12.2)} ${f(3, 11.4)} ${f(8, 12.2)}C${f(12, 12.8)} ${f(17, 12.8)} ${f(19.2, 11.6)}C${f(19.8, 9.4)} ${f(17, 7.8)} ${f(13.6, 7)}C${f(9.6, 6)} ${f(7, 3.6)} ${f(4.8, -0.4)}C${f(2, 1.4)} ${f(-2.4, 1.2)} ${f(-5.4, -1)}z`;
		const [main, dark, light] = far
			? [c.redDark, '#8f2419', c.redDark]
			: [c.red, c.redDark, c.redLight];
		return (
			fill(
				`M${f(9, 13.4)}L${f(9.8, 15.4)}L${f(14.2, 15.4)}L${f(15, 13.4)}zM${f(-5.4, 12)}L${f(-5, 13.8)}L${f(-1.6, 13.6)}L${f(-1, 12)}z`,
				c.ink
			) +
			fill(upper, main) +
			inside(
				upper,
				fill(
					`M${f(-9, -2)}L${f(-1.6, 0)}C${f(-0.6, 5)} ${f(2.6, 8.6)} ${f(8, 13)}L${f(-9, 14)}z`,
					dark,
					'opacity=".75"'
				) +
					line(`M${f(6.6, 2.6)}C${f(9, 5.4)} ${f(13, 7.6)} ${f(18, 8.8)}`, light, 1.3) +
					line(`M${f(13.4, 9.8)}L${f(16.6, 10.3)}M${f(12.8, 11.2)}L${f(15.8, 11.6)}`, dark, 0.7)
			) +
			fill(
				`M${f(-7, 10.2)}C${f(-7.4, 12)} ${f(-6.4, 13.2)} ${f(-4, 13)}C${f(0, 12.6)} ${f(4, 12.2)} ${f(8, 13.4)}C${f(12, 14.4)} ${f(17.6, 14.4)} ${f(19.6, 11.2)}C${f(15, 12.6)} ${f(11, 12)} ${f(8, 11.6)}C${f(3, 10.8)} ${f(-2, 11.8)} ${f(-7, 10.2)}z`,
				far ? c.whiteShade : c.white
			) +
			(far
				? ''
				: line(
						`M${f(4.6, 2.6)}L${f(9, 7)}M${f(1.6, 5.4)}L${f(8.6, 5)}M${f(4.4, 8.4)}L${f(11.6, 7)}`,
						c.white,
						0.7
					) +
					dot(add(ankle, turn([4, 6.4], pitch)), 1.9, c.white) +
					dot(add(ankle, turn([4, 6.4], pitch)), 0.9, c.ink))
		);
	};
	/** A running shoe with a thick sole. */
	const runShoe = (ankle, pitch, c, far) => {
		/** A point of the shoe, turned along with it. */
		const f = (x, y) => at(add(ankle, turn([x, y], pitch)));
		const upper = `M${f(-5.6, -0.6)}C${f(-7.2, 2)} ${f(-8, 5.4)} ${f(-7.4, 9)}L${f(19, 10)}C${f(20.4, 7.6)} ${f(17, 5.6)} ${f(13, 5)}C${f(9.4, 4.2)} ${f(7, 2)} ${f(5, -1.6)}C${f(2, 0.8)} ${f(-2, 1.4)} ${f(-5.6, -0.6)}z`;
		return (
			fill(upper, far ? c.redDark : c.red) +
			inside(
				upper,
				fill(
					`M${f(-10, -3)}L${f(-2.6, 0)}C${f(-1.6, 4)} ${f(-1, 7)} ${f(0.6, 11)}L${f(-10, 12)}z`,
					far ? '#8f2419' : c.redDark,
					'opacity=".75"'
				) +
					line(
						`M${f(14, 11)}C${f(14.6, 8)} ${f(17, 6.6)} ${f(20, 6.6)}`,
						far ? c.red : c.redLight,
						1.8
					)
			) +
			fill(
				`M${f(-8, 7.8)}C${f(-9.2, 10)} ${f(-8.6, 13.6)} ${f(-6, 13.8)}C${f(0, 14)} ${f(3, 12.4)} ${f(8, 13)}C${f(12.6, 13.6)} ${f(18, 13.6)} ${f(20.8, 9)}C${f(12, 10.4)} ${f(3, 9.4)} ${f(-8, 7.8)}z`,
				far ? c.whiteShade : c.white
			) +
			line(
				`M${f(-7, 13.6)}C${f(0, 13.6)} ${f(3, 12.2)} ${f(8, 12.8)}C${f(12, 13.4)} ${f(16, 13.4)} ${f(18.6, 11.6)}`,
				far ? c.metalDark : c.yellow,
				1.1
			) +
			(far
				? ''
				: line(
						`M${f(4.4, 2.8)}L${f(8.6, 1.8)}M${f(6.4, 4.8)}L${f(10.4, 3.4)}M${f(8.8, 6.2)}L${f(12.4, 4.6)}`,
						c.white,
						1
					) + line(`M${f(-1, 8)}C${f(1, 4.4)} ${f(4, 6)} ${f(6, 8.2)}`, c.white, 1.1))
		);
	};
	/** A bare foot, relaxed. */
	const bareFoot = (ankle, pitch, c, far) => {
		/** A point of the bare foot, turned along with it. */
		const f = (x, y) => at(add(ankle, turn([x, y], pitch)));
		const shape = `M${f(-3.6, -2)}C${f(-4.4, 2)} ${f(-6.4, 5)} ${f(-5.4, 8.4)}C${f(-4, 10.4)} ${f(0, 9)} ${f(4, 9)}C${f(8, 9.2)} ${f(12, 10.6)} ${f(17, 10)}C${f(19.4, 9.4)} ${f(18.8, 7)} ${f(16.4, 6.4)}C${f(11, 5)} ${f(6.4, 3)} ${f(3.8, -2)}z`;
		return (
			fill(shape, far ? c.skinShade : c.skin) +
			inside(
				shape,
				line(
					`M${f(-6, 9)}C${f(0, 8)} ${f(8, 9.4)} ${f(18, 10)}`,
					far ? '#e2a981' : c.skinShade,
					2.6
				)
			) +
			(far
				? ''
				: line(`M${f(15.6, 6.6)}L${f(15, 8.4)}M${f(13.4, 6)}L${f(13, 7.8)}`, c.skinDeep, 0.6))
		);
	};
	/** The colors of a leg: the far one is darker. */
	const tones = (c, far) =>
		far
			? {
					skin: c.skinShade,
					shade: '#e2a981',
					deep: '#c98560',
					light: c.skinShade,
					cloth: c.kitDeep,
					clothDark: c.kitDeep,
					clothLight: c.kitDark
				}
			: {
					skin: c.skin,
					shade: c.skinShade,
					deep: c.skinDeep,
					light: c.skinLight,
					cloth: c.kitDark,
					clothDark: c.kitDeep,
					clothLight: c.kit
				};
	/** Knee to foot: calf, sock and shoe, or a bare foot. */
	const lower = (knee, ankle, pitch, c, far, shod = 'ride') => {
		const K = beside(knee, ankle);
		const { skin, shade, deep, light } = tones(c, far);
		const calf = blob([
			K(-0.05, 3.6),
			K(0.03, 5.6),
			K(0.12, 5.4),
			K(0.3, 4.8),
			K(0.6, 4),
			K(0.85, 3.4),
			K(1.02, 3.2),
			K(1.03, -3),
			K(0.9, -3.2),
			K(0.72, -4.2),
			K(0.56, -6.3),
			K(0.41, -8.2),
			K(0.27, -8.4),
			K(0.13, -6.8),
			K(0, -5.4),
			K(-0.06, -2)
		]);
		const top = shod === 'run' ? 0.8 : 0.66;
		const sock = cuffed(
			[K(top, 4.5), K(top + 0.14, 4.1), K(0.94, 3.8), K(1.04, 4)],
			[K(1.04, -3.9), K(0.93, -3.9), K(top + 0.14, -4.5), K(top, shod === 'run' ? -4.6 : -5.5)]
		);
		/** A line straight across the leg, `t` of the way down. */
		const across = (t, v = 7) => `M${at(K(t, v))}L${at(K(t, -v))}`;
		const skinPart =
			fill(calf, skin) +
			inside(
				calf,
				line(
					wave([K(-0.05, -6), K(0.14, -7), K(0.34, -7.4), K(0.55, -5), K(0.8, -3.2), K(1, -2.8)]),
					shade,
					5.4
				) +
					fold(K(0.1, -1), K(0.3, -1.6), K(0.56, -4.4), 0.9, deep, 'opacity=".5"') +
					fold(K(0.06, 4), K(0.36, 4), K(0.7, 1.8), 1, light)
			);
		if (shod === 'bare') return bareFoot(ankle, pitch, c, far) + skinPart;
		return `${skinPart}${fill(sock, far ? c.whiteShade : c.white)}${inside(
			sock,
			line(
				wave([K(top, -4.4), K(top + 0.16, -3.6), K(1.04, -3)]),
				far ? '#b4c8c6' : c.whiteShade,
				3
			) +
				line(
					`M${at(K(top + 0.1, 1.8))}L${at(K(1, 1.4))}M${at(K(top + 0.1, -0.2))}L${at(K(1, -0.3))}`,
					far ? '#b4c8c6' : c.whiteShade,
					0.5
				) +
				line(across(top + 0.025), far ? c.kitDark : c.kit, 1.7, flat) +
				line(across(top + 0.09), far ? c.yellowDark : c.yellow, 1, flat)
		)}${(shod === 'run' ? runShoe : rideShoe)(ankle, pitch, c, far)}`;
	};
	/** Hip to knee: the thigh, in tight or in loose shorts. */
	const upper = (hip, knee, c, far, loose = false) => {
		const T = beside(hip, knee);
		const { skin, shade, deep, light, cloth, clothDark, clothLight } = tones(c, far);
		const thigh = blob([
			T(-0.04, 7),
			T(0.12, 9.8),
			T(0.35, 10.4),
			T(0.6, 9.3),
			T(0.76, 8.2),
			T(0.88, 6.9),
			T(0.98, 6.3),
			T(1.08, 3.8),
			T(1.09, -0.6),
			T(1, -5),
			T(0.86, -5.9),
			T(0.66, -7.4),
			T(0.4, -9.2),
			T(0.15, -10.2),
			T(-0.04, -8)
		]);
		const hem = loose ? 0.5 : 0.64;
		const shorts = loose
			? cuffed(
					[T(-0.24, 6), T(-0.08, 9.8), T(0.12, 12), T(0.34, 13), T(hem + 0.03, 13.4)],
					[T(hem - 0.03, -12.4), T(0.3, -12.4), T(0.08, -12), T(-0.12, -10), T(-0.24, -4)]
				)
			: cuffed(
					[T(-0.24, 5), T(-0.1, 9), T(0.08, 11), T(0.32, 11.4), T(hem, 9.9)],
					[T(hem, -8.3), T(0.42, -9.9), T(0.16, -11.2), T(-0.08, -10.6), T(-0.24, -5)]
				);
		return `${fill(thigh, skin)}${inside(
			thigh,
			line(wave([T(0.1, -9.6), T(0.4, -8), T(0.7, -5.8), T(0.94, -4)]), shade, 6.4) +
				fold(T(0.64, 2.4), T(0.8, -0.2), T(0.96, 2), 0.9, deep, 'opacity=".45"') +
				fold(T(0.6, 7.4), T(0.78, 7.4), T(0.92, 4.4), 1.2, light) +
				fold(T(0.93, -0.4), T(1.03, 1), T(1.07, 4.4), 1.1, deep, 'opacity=".5"') +
				fold(T(0.96, 5), T(1.02, 4.4), T(1.05, 2.6), 0.9, light)
		)}${fill(shorts, cloth)}${inside(
			shorts,
			line(wave([T(-0.2, -9), T(0.1, -9.6), T(0.4, -8.4), T(0.7, -7)]), clothDark, 7) +
				line(
					loose
						? wave([T(-0.4, 0.4), T(0.1, 0.8), T(0.3, 0.4), T(0.56, 1)])
						: wave([T(-0.4, 1.2), T(0.1, 2), T(0.35, 1.8), T(0.7, 1.4)]),
					loose ? c.white : clothLight,
					loose ? 1.4 : 3.2,
					loose ? 'opacity=".85"' : 'opacity=".5"'
				) +
				fold(T(-0.04, 8.6), T(0.3, 11.6), T(0.62, 8), 1.3, clothLight, 'opacity=".9"') +
				fold(T(-0.02, 9.6), T(0.1, 5), T(0.02, -2), 1, clothDark) +
				fold(T(0.1, 10.4), T(0.2, 7), T(0.13, 2), 0.9, clothDark) +
				fold(T(0.46, -8), T(0.4, -3), T(0.5, 0.6), 0.8, clothDark, 'opacity=".8"') +
				(loose
					? ''
					: line(
							`M${at(T(hem - 0.035, 12))}L${at(T(hem - 0.035, -12))}`,
							far ? c.kitDark : c.kit,
							3.4,
							flat
						) +
						line(
							`M${at(T(hem - 0.09, 12))}L${at(T(hem - 0.09, -12))}`,
							far ? c.whiteShade : c.white,
							0.8,
							flat
						))
		)}`;
	};
	/** A leg from hip to foot. The far one lies in the shade. */
	const leg = (hip, ankle, pitch, c, far, { run = false, way = 1 } = {}) => {
		const knee = bend(hip, ankle, 44.5, 43.5, way);
		return lower(knee, ankle, pitch, c, far, run ? 'run' : 'ride') + upper(hip, knee, c, far, run);
	};
	/** An arm from shoulder to wrist: sleeve, glove or bare hand, and the watch. */
	const arm = (
		shoulder,
		hand,
		c,
		far,
		{ way = -1, one = 30, two = 27, bare = false, watch = false, lit = 1 } = {}
	) => {
		const elbow = bend(shoulder, hand, one, two, way);
		const A = beside(shoulder, elbow);
		const B = beside(elbow, hand);
		const [skin, shade, light] = far
			? [c.skinShade, '#e2a981', c.skinShade]
			: [c.skin, c.skinShade, c.skinLight];
		const upper = blob([
			A(-0.05, 5),
			A(0.2, 5.4),
			A(0.5, 5.2),
			A(0.8, 4.4),
			A(1.02, 3.8),
			A(1.1, 0),
			A(1.02, -4),
			A(0.8, -4.8),
			A(0.5, -5.6),
			A(0.2, -5.6),
			A(-0.05, -5)
		]);
		const fore = blob([
			B(-0.08, 3),
			B(0.08, 4.6),
			B(0.26, 4.8),
			B(0.55, 3.8),
			B(0.85, 2.7),
			B(1.02, 2.5),
			B(1.02, -2.4),
			B(0.84, -2.5),
			B(0.55, -3.5),
			B(0.28, -4.5),
			B(0.08, -4.4),
			B(-0.08, -2.6)
		]);
		const hem = 0.72;
		const sleeve = cuffed(
			[A(-0.16, 5), A(0, 6.8), A(0.24, 7), A(0.5, 6.5), A(hem, 6)],
			[A(hem, -6.4), A(0.5, -6.8), A(0.2, -7), A(-0.02, -6.4), A(-0.16, -4)]
		);
		return `${fill(fore, skin)}${inside(
			fore,
			line(wave([B(-0.05, -4), B(0.25, -3.8), B(0.6, -2.7), B(1, -1.8)]), shade, 3) +
				fold(B(0.04, 3), B(0.36, 3.6), B(0.72, 1.2), 0.9, light)
		)}${fill(upper, skin)}${inside(upper, line(wave([A(0.5, -5), A(0.8, -4), A(1.05, -3)]), shade, 3.4) + fold(A(0.95, 2.6), A(1.02, 0.6), A(0.98, -2.4), 0.8, c.skinDeep, 'opacity=".5"'))}${
			bare
				? ''
				: fill(sleeve, far ? c.kitDark : c.kit) +
					inside(
						sleeve,
						line(
							wave([A(-0.1, -6 * lit), A(0.3, -6 * lit), A(0.8, -5.4 * lit)]),
							far ? c.kitDeep : c.kitDark,
							5,
							'opacity=".55"'
						) +
							fold(
								A(-0.04, 5.4 * lit),
								A(0.3, 6 * lit),
								A(0.66, 4.2 * lit),
								1.2,
								far ? c.kit : c.kitLight,
								'opacity=".9"'
							) +
							fold(
								A(0.2, -6),
								A(0.34, -1),
								A(0.3, 3.4),
								0.9,
								far ? c.kitDeep : c.kitDark,
								'opacity=".75"'
							) +
							fold(
								A(0.36, -6),
								A(0.48, -2),
								A(0.44, 2),
								0.8,
								far ? c.kitDeep : c.kitDark,
								'opacity=".75"'
							) +
							line(
								`M${at(A(hem - 0.05, 9))}L${at(A(hem - 0.05, -9))}`,
								far ? c.whiteShade : c.white,
								3,
								flat
							) +
							line(
								`M${at(A(hem - 0.13, 9))}L${at(A(hem - 0.13, -9))}`,
								far ? c.yellowDark : c.yellow,
								0.9,
								flat
							)
					)
		}${watch ? line(`M${at(B(0.75, 3.2))}L${at(B(0.75, -3.2))}`, c.ink, 2.2, flat) + dot(B(0.75, 0.6), 2.2, c.ink) + dot(B(0.75, 0.6), 1.4, c.white) + line(`M${at(B(0.75, 0.6))}l.7 -.5M${at(B(0.75, 0.6))}l0 -.9`, c.ink, 0.4) : ''}`;
	};
	/** A gloved hand over the hood, with its fingers on the lever. */
	const onHood = ([x, y], c, far) => {
		/** A point of the hand, counted from the wrist. */
		const p = (a, b) => at([x + a, y + b]);
		const skin = far ? c.skinShade : c.skin;
		return (
			line(`M${p(1.6, -0.6)}Q${p(5.6, 0.4)} ${p(6, 5.4)}`, skin, 2.7) +
			line(`M${p(0.4, 0.6)}Q${p(3.6, 2.2)} ${p(3.4, 6.6)}`, skin, 2.7) +
			line(`M${p(-1.2, 1.4)}Q${p(1.4, 3)} ${p(1, 6.8)}`, skin, 2.6) +
			(far
				? ''
				: line(
						`M${p(2.2, 1.4)}Q${p(4.4, 2.6)} ${p(4.7, 6)}M${p(0.6, 2.4)}Q${p(2.4, 3.8)} ${p(2.3, 6.8)}`,
						c.skinDeep,
						0.5
					)) +
			fill(
				`M${p(-6.4, -3.6)}C${p(-3.6, -4.6)} ${p(0.4, -4.4)} ${p(2.8, -2.2)}C${p(4.6, -0.6)} ${p(4.8, 1)} ${p(3.6, 1.8)}C${p(1.6, 3)} ${p(-1.4, 3.8)} ${p(-3.8, 3)}C${p(-6.2, 2)} ${p(-7.4, -2.6)} ${p(-6.4, -3.6)}z`,
				far ? c.kitDeep : c.kitDark
			) +
			(far
				? ''
				: line(`M${p(-3.4, -2.8)}Q${p(-0.4, -2.6)} ${p(1.8, -0.8)}`, c.kitLight, 0.9) +
					line(`M${p(-5.8, -3.4)}Q${p(-5.4, 0.4)} ${p(-3.6, 2.6)}`, c.white, 0.9))
		);
	};
	/** A gloved fist round the low part of the bar, seen from the back of the hand. */
	const onDrop = ([x, y], c, far) => {
		/** A point of the hand, counted from the wrist. */
		const p = (a, b) => at([x + a, y + b]);
		const skin = far ? c.skinShade : c.skin;
		return (
			// The fingers go round the bar from the front and end below it.
			line(`M${p(3.4, -2)}Q${p(6.4, -0.4)} ${p(4.6, 2.6)}`, skin, 2.8) +
			line(`M${p(1.8, -0.6)}Q${p(4.4, 1.2)} ${p(2.6, 3.8)}`, skin, 2.8) +
			line(`M${p(-0.4, 0.2)}Q${p(2, 2)} ${p(0.2, 4.4)}`, skin, 2.7) +
			(far
				? ''
				: line(
						`M${p(3, -0.2)}Q${p(4.8, 1)} ${p(3.6, 3)}M${p(1, 0.8)}Q${p(2.8, 2)} ${p(1.4, 3.9)}`,
						c.skinDeep,
						0.5
					)) +
			fill(
				`M${p(-5.6, -4.8)}C${p(-3, -6.2)} ${p(1.6, -5.8)} ${p(3.8, -3.6)}C${p(5.2, -2.2)} ${p(5, -0.4)} ${p(3.4, 0.4)}C${p(1.2, 1.6)} ${p(-1.4, 2.2)} ${p(-3.4, 1.2)}C${p(-5.4, 0.2)} ${p(-6.6, -3.6)} ${p(-5.6, -4.8)}z`,
				far ? c.kitDeep : c.kitDark
			) +
			(far
				? ''
				: line(`M${p(-3, -4.4)}Q${p(0.4, -4.4)} ${p(2.8, -2.2)}`, c.kitLight, 0.9) +
					line(`M${p(-5.2, -4.6)}Q${p(-5.2, -1.4)} ${p(-3.4, 1)}`, c.white, 0.9))
		);
	};
	/** A hand that points along the arm: a fist, or open with spread fingers. */
	const hand = (wrist, way, c, far, { open = false, glove = false } = {}) => {
		/** A point of the hand, turned along with it. */
		const f = (x, y) => at(add(wrist, turn([x, y], way)));
		const skin = far ? c.skinShade : c.skin;
		const fingers = open
			? line(
					`M${f(4, -2)}L${f(10, -4.6)}M${f(5, -0.6)}L${f(12, -1.4)}M${f(5, 0.8)}L${f(11.6, 1.8)}M${f(4, 2)}L${f(9.6, 4.6)}`,
					skin,
					2.2
				) + line(`M${f(1.4, -2)}L${f(3.4, -7)}`, skin, 2.4)
			: line(`M${f(1.4, -2.2)}Q${f(5, -4)} ${f(6.4, -0.6)}`, skin, 2.4);
		return `${fingers}${fill(
			blob(
				[
					[-1.6, -2.5],
					[2, -3.3],
					[6, -2.7],
					[open ? 7 : 8, 0],
					[6, 2.9],
					[2, 3.3],
					[-1.6, 2.5]
				].map(([x, y]) => add(wrist, turn([x, y], way)))
			),
			glove ? (far ? c.kitDeep : c.kitDark) : skin
		)}${
			glove
				? line(`M${f(-1, -2.6)}L${f(-1, 2.6)}`, c.white, 0.9)
				: open || far
					? ''
					: line(
							`M${f(4.6, -1.8)}L${f(7.4, -1.6)}M${f(4.8, 0)}L${f(7.8, 0)}M${f(4.6, 1.7)}L${f(7, 1.6)}`,
							c.skinDeep,
							0.5
						)
		}`;
	};
	/** The jersey from hip to neck. */
	const torso = (hip, neck, c, { round = 1, run = false, number = false } = {}) => {
		const P = beside(hip, neck);
		const low = run ? -0.12 : 0;
		const hem = [P(low + 0.05, -9.6), P(low - 0.03, 1), P(low, 11.9)];
		const shape = `M${at(P(low, 11.9))}${flow([
			P(low, 11.9),
			P(0.22, 12.2 + round * 0.8),
			P(0.46, 12.4 + round * 2),
			P(0.7, 11.8 + round * 2.4),
			P(0.88, 9.6 + round * 1.4),
			P(1.02, 5.8),
			P(1.05, 1),
			P(1.02, -4.2),
			P(0.9, -7.6),
			P(0.72, -9.8),
			P(0.52, -10),
			P(0.3, -9.4),
			P(low + 0.05, -9.6)
		])}${flow(hem)}z`;
		/** A line across the jersey, a little bent, as cloth goes around a body. */
		const over = (t, bow = 1.6, v = 18) =>
			wave([P(t + 0.02, v), P(t - bow / 50, 0), P(t + 0.02, -v)]);
		return `${
			run
				? ''
				: // What sticks out of the back pockets: a banana and a rolled jacket.
					fill(
						`M${at(P(0.26, 14))}C${at(P(0.34, 17.6 + round))} ${at(P(0.45, 19.4 + round))} ${at(P(0.545, 17.8 + round))}L${at(P(0.55, 16 + round))}C${at(P(0.47, 16 + round))} ${at(P(0.42, 14.4 + round))} ${at(P(0.4, 11))}z`,
						c.yellow
					) +
					line(
						wave([P(0.32, 13.4 + round), P(0.42, 16.4 + round), P(0.53, 16.8 + round)]),
						c.yellowDark,
						0.8
					) +
					line(wave([P(0.55, 17.1 + round), P(0.585, 17.4 + round)]), c.hair, 1.6)
		}${fill(shape, c.kit)}${inside(
			shape,
			fold(P(0.1, 11.6), P(0.56, 15.4 + 4 * round), P(0.99, 6.6), 2.3, c.kitLight, 'opacity=".8"') +
				line(over(0.43), c.white, 4.6, flat) +
				line(over(0.5), c.yellow, 1.2, flat) +
				line(
					wave([P(0, -8), P(0.3, -9.4), P(0.55, -10), P(0.8, -8.8), P(1, -6)]),
					c.ink,
					8,
					'opacity=".22"'
				) +
				(run
					? ''
					: fill(
							`M${at(P(0.02, 16))}L${at(P(0.345, 17))}L${at(P(0.33, 5.6))}Q${at(P(0.2, 4))} ${at(P(0.02, 4.4))}z`,
							c.kitDark,
							'opacity=".4"'
						) +
						line(wave([P(0.345, 17), P(0.33, 11), P(0.33, 5.6)]), c.kitLight, 0.9) +
						line(`M${at(P(0.33, 9.6))}L${at(P(0.1, 8.6))}`, c.kitDark, 0.6, 'opacity=".7"')) +
				fold(P(0.24, -10), P(0.3, -4), P(0.24, 1.6), 1, c.kitDark, 'opacity=".85"') +
				fold(P(0.32, -10), P(0.37, -6), P(0.33, -2), 0.8, c.kitDark, 'opacity=".85"') +
				fold(P(0.62, -9.6), P(0.6, -4), P(0.7, 2.6), 1, c.kitDark, 'opacity=".7"') +
				fold(P(0.55, -9.8), P(0.545, -6), P(0.6, -2), 0.8, c.kitDark, 'opacity=".7"') +
				(number
					? fill(
							`M${at(P(0.08, 9.4))}L${at(P(0.37, 10.4))}L${at(P(0.37, -4))}L${at(P(0.08, -5))}z`,
							c.white
						) +
						line(`M${at(P(0.12, 5.6))}L${at(P(0.32, 5.9))}L${at(P(0.28, 7.8))}`, c.ink, 1.5) +
						line(
							`M${at(P(0.32, -1.2))}C${at(P(0.32, 3))} ${at(P(0.14, 4))} ${at(P(0.12, 1.4))}C${at(P(0.11, -1.6))} ${at(P(0.22, -2))} ${at(P(0.22, 1.6))}`,
							c.ink,
							1.5
						)
					: '') +
				line(wave(hem), c.kitDark, 3.4) +
				(run ? '' : line(wave(hem), c.whiteShade, 0.9)) +
				fold(P(0.98, -7), P(0.94, 0), P(0.98, 8), 1.6, c.kitDark, 'opacity=".6"')
		)}`;
	};
	/** The seat of the shorts, on the saddle. */
	const seat = (hip, c, run) =>
		fill(
			blob(
				[
					[-11.4, -3],
					[-8, -10],
					[0, -12],
					[8, -8],
					[9, 4],
					[2, 11],
					[-6, 10.4],
					[-10.8, 5]
				].map((v) => add(hip, run ? mul(v, 0.94) : v))
			),
			c.kitDark
		) + fold(add(hip, [-10.6, -4]), add(hip, [-13, 5]), add(hip, [-3, 10.6]), 1.8, c.kitDeep);
	/** The neck, from the body to the head. */
	const neckOf = (neck, skull, c) => {
		const N = beside(add(neck, mul(unit(sub(neck, skull)), 4)), skull);
		const shape = cuffed([N(0, 5.6), N(0.5, 5), N(1, 5.6)], [N(1, -5), N(0.5, -4.6), N(0, -5.6)]);
		return (
			fill(shape, c.skin) +
			inside(shape, line(wave([N(0.2, -4), N(0.6, -2), N(0.95, 4)]), c.skinShade, 6))
		);
	};
	/** The collar of the jersey around the neck. */
	const collar = (neck, skull, c) => {
		const N = beside(add(neck, mul(unit(sub(neck, skull)), 4)), skull);
		const shape = cuffed(
			[N(0.1, 6.6), N(0.24, 6.4), N(0.4, 5.6)],
			[N(0.36, -5.4), N(0.2, -6.4), N(0.06, -7)]
		);
		return (
			fill(shape, c.kitDark) +
			inside(
				shape,
				line(wave([N(0.4, 6), N(0.42, 0), N(0.36, -6)]), c.kitLight, 1.1) +
					line(wave([N(0.1, -6), N(0.4, -5)]), c.kitDeep, 4)
			)
		);
	};
	/** The helmet, also without a head in it. */
	const helmet = (mid, tilt, c) => {
		/** A point of the head, tilted along with it. */
		const p = (x, y) => at(add(mid, turn([x * 1.06, y * 1.06], tilt)));
		const shell = `M${p(13.6, -4.6)}C${p(14.6, -8.4)} ${p(11.4, -13.4)} ${p(5.4, -15.6)}C${p(-1.6, -18)} ${p(-9.6, -15.4)} ${p(-13.4, -9.4)}C${p(-15, -6.6)} ${p(-16.4, -3.4)} ${p(-15.6, -1)}C${p(-13, 0.4)} ${p(-10, 0.2)} ${p(-8, -1)}C${p(-5, -2.8)} ${p(-1, -4.2)} ${p(3, -4.8)}C${p(7, -5.6)} ${p(11, -5.2)} ${p(13.6, -4.6)}z`;
		return (
			fill(shell, c.white) +
			inside(
				shell,
				line(`M${p(-17, -1.6)}C${p(-10, -4.4)} ${p(2, -7)} ${p(15, -5.4)}`, c.kitDark, 4.4) +
					line(`M${p(-15.4, -6)}C${p(-8, -9)} ${p(3, -10.6)} ${p(14.6, -8.6)}`, c.whiteShade, 1.2) +
					fill(
						`M${p(9.6, -9.4)}C${p(7, -12.4)} ${p(3, -13.6)} ${p(-0.4, -13.4)}C${p(2, -11.4)} ${p(5.6, -9.8)} ${p(9.6, -9.4)}zM${p(1.6, -9.8)}C${p(-1.4, -12.2)} ${p(-5, -12.8)} ${p(-8, -12)}C${p(-6, -10.2)} ${p(-2.4, -9.2)} ${p(1.6, -9.8)}zM${p(-6.4, -8)}C${p(-9, -9.4)} ${p(-11, -8.6)} ${p(-12.6, -7)}C${p(-10.6, -6.2)} ${p(-8.4, -6.8)} ${p(-6.4, -8)}zM${p(3, -15)}C${p(0, -16.4)} ${p(-4, -16.6)} ${p(-7, -15.4)}C${p(-4, -14.6)} ${p(0, -14.4)} ${p(3, -15)}z`,
						c.ink
					) +
					line(`M${p(-9, -13.4)}C${p(-5, -15.6)} ${p(1, -15.8)} ${p(6, -13.8)}`, c.red, 1.1)
			)
		);
	};
	/** The head, turned by some degrees: helmet, cap or bare hair. The face stays empty. */
	const head = (mid, tilt, c, wear = 'helmet') => {
		/** A point of the head, tilted along with it. */
		const p = (x, y) => at(add(mid, turn([x * 1.06, y * 1.06], tilt)));
		const face = `M${p(9, -7)}C${p(10.8, -4)} ${p(11.2, -1.4)} ${p(11.2, 1)}C${p(11.2, 3.6)} ${p(10.6, 5)} ${p(10.4, 6.6)}C${p(10.4, 9.4)} ${p(8.8, 11.8)} ${p(6, 12)}C${p(2.8, 12.2)} ${p(-0.6, 10.4)} ${p(-3, 7.4)}L${p(-7.6, 2)}L${p(-8, -8)}L${p(2, -12)}z`;
		const glasses = `M${p(12.6, -2.6)}C${p(13, 0.2)} ${p(12.4, 3)} ${p(10.8, 3.4)}C${p(8.4, 3.8)} ${p(5.6, 2.6)} ${p(4, 0.4)}C${p(3.4, -0.6)} ${p(3.2, -2)} ${p(3.6, -3)}z`;
		const tail = c.tail
			? wear === 'helmet'
				? fill(
						`M${p(-9.4, -1.6)}C${p(-17, -4)} ${p(-23, 1)} ${p(-31, 0.4)}C${p(-28, 4)} ${p(-24, 5.4)} ${p(-20, 5.4)}C${p(-23.6, 7.4)} ${p(-27, 8)} ${p(-30, 7.6)}C${p(-24, 12)} ${p(-14, 9.4)} ${p(-8.4, 3.4)}z`,
						c.hair
					) +
					line(`M${p(-10, 0)}C${p(-15, -1)} ${p(-20, 2)} ${p(-25, 2.2)}`, c.hairLight, 0.9) +
					line(`M${p(-11.6, -1.6)}L${p(-11.4, 3.6)}`, c.yellow, 1.8)
				: fill(
						`M${p(-8, -8)}C${p(-16, -14)} ${p(-24, -8)} ${p(-31, -11)}C${p(-29, -6)} ${p(-25, -3)} ${p(-20, -2.6)}C${p(-24, 0)} ${p(-27, 0.4)} ${p(-30, 0)}C${p(-24, 5)} ${p(-13, 2)} ${p(-7.4, -3)}z`,
						c.hair
					) +
					line(`M${p(-10, -7)}C${p(-15, -9)} ${p(-20, -5)} ${p(-26, -6)}`, c.hairLight, 0.9) +
					line(`M${p(-10.4, -9)}L${p(-9.6, -3)}`, c.yellow, 1.8)
			: '';
		const hair =
			wear === 'helmet'
				? fill(
						`M${p(-8.6, -3)}C${p(-9, 0.6)} ${p(-8, 3.6)} ${p(-6, 5.6)}C${p(-4.8, 5)} ${p(-4.2, 3.4)} ${p(-3.6, 1.2)}L${p(-0.6, -0.4)}L${p(0.4, 3)}L${p(1.8, -5)}z`,
						c.hair
					)
				: fill(
						`M${p(-8.4, 4.6)}C${p(-13.4, -3)} ${p(-10.6, -14)} ${p(-1.6, -15.6)}C${p(6, -17)} ${p(12.6, -12.6)} ${p(11.2, -5)}C${p(8.4, -7.6)} ${p(5, -8.4)} ${p(2, -7.6)}C${p(1.4, -5)} ${p(1.8, -2.6)} ${p(0.6, 1.6)}L${p(-1, -0.6)}L${p(-3.8, 0.6)}C${p(-4.6, 3)} ${p(-6, 5)} ${p(-8.4, 4.6)}z`,
						c.hair
					) +
					line(
						`M${p(-8, -6)}C${p(-6, -11)} ${p(-1, -13)} ${p(4, -12.6)}M${p(-8.6, -1.6)}C${p(-8, -4)} ${p(-6.6, -6)} ${p(-5, -7.4)}`,
						c.hairLight,
						1
					);
		const ear =
			`<ellipse rx="2.200" ry="3.200" transform="translate(${p(-1.8, 1.8)}) rotate(${tilt - 8})" fill="${c.skin}"/>` +
			line(`M${p(-2.6, 0)}Q${p(-0.4, 0.6)} ${p(-1.4, 3.6)}`, c.skinDeep, 0.7);
		const top =
			wear === 'helmet'
				? line(
						`M${p(5.4, -5)}C${p(4, 0)} ${p(1.4, 5)} ${p(2.2, 11.4)}M${p(-5.4, -1.6)}C${p(-4, 3)} ${p(-1, 7)} ${p(2.2, 11.4)}`,
						c.ink,
						0.8
					) +
					dot(add(mid, turn([0.4, 7.6], tilt)), 0.9, c.ink) +
					helmet(mid, tilt, c)
				: wear === 'cap'
					? fill(
							`M${p(-9.8, -6)}C${p(-10, -14)} ${p(-3, -17)} ${p(2, -16.4)}C${p(8.6, -15.6)} ${p(12, -11)} ${p(11.4, -6.4)}C${p(4, -8.6)} ${p(-4, -8.4)} ${p(-9.8, -6)}z`,
							c.white
						) +
						fill(
							`M${p(6, -8.2)}C${p(11, -9)} ${p(17, -7.6)} ${p(18.4, -5.4)}C${p(14, -5.6)} ${p(10, -5.8)} ${p(7, -6.6)}z`,
							c.red
						) +
						line(`M${p(1.6, -16)}C${p(3.4, -13)} ${p(3.6, -10.6)} ${p(3, -8)}`, c.red, 1.6)
					: '';
		return `${tail}${fill(face, c.skin)}${inside(
			face,
			line(`M${p(-6, 3)}C${p(-2, 8.6)} ${p(2, 12.4)} ${p(7.6, 11.6)}`, c.skinShade, 4) +
				line(`M${p(-4, -3)}C${p(2, -6)} ${p(8, -6)} ${p(12, -4.6)}`, c.skinShade, 3.4) +
				''
		)}${hair}${ear}${wear === 'none' ? '' : line(`M${p(4.4, -1.6)}L${p(-2.4, -0.8)}`, c.ink, 1.1) + fill(glasses, c.night ? '#dff3ee' : c.yellow) + inside(glasses, fill(`M${p(14, -4)}L${p(14, 5)}L${p(9, 5)}C${p(10.6, 2)} ${p(10.4, -1)} ${p(8.6, -4)}z`, c.night ? '#9fc9c6' : c.red, 'opacity=".75"') + line(`M${p(5.4, -2)}L${p(6.8, 1.4)}`, c.white, 1.1, 'opacity=".8"')) + line(`M${p(12.6, -2.6)}L${p(3.6, -3)}`, c.ink, 1.3)}${top}`;
	};

	/* ---- poses ---- */
	const POSES = {
		/** Upright, hands on the tops: an easy day. */
		easy: {
			hip: [21, -73.5],
			lean: 50,
			hand: [90.6, -55],
			crank: 66,
			look: -2,
			round: 0.5,
			pitch: 4
		},
		/** Hands on the hoods: a steady day. */
		steady: {
			hip: [21, -73.5],
			lean: 39,
			hand: [98.6, -57.6],
			crank: 30,
			look: 4,
			round: 1,
			pitch: 8
		},
		/** Out of the saddle: a hard day. */
		climb: {
			hip: [38, -87],
			lean: 29,
			hand: [98.6, -57.6],
			crank: 12,
			look: 10,
			round: 1.5,
			pitch: 18
		},
		/** Low over the bar and out of the saddle: everything there is. */
		sprint: {
			hip: [44, -88],
			lean: 15,
			hand: [96.4, -40.6],
			crank: 34,
			look: 0,
			round: 1.2,
			pitch: 24,
			low: true
		},
		/** Both arms up: done. */
		won: { hip: [21, -73.5], lean: 75, crank: 88, look: -10, round: 0.1, pitch: 0, up: true },
		/** Standing still with one foot on the ground. */
		wait: {
			hip: [31, -66],
			lean: 60,
			hand: [90.6, -55],
			crank: 200,
			look: -2,
			round: 0.4,
			pitch: 2,
			stand: true
		}
	};
	/** Where the rider's parts are, for the drawing and for its shadow. */
	const joints = (pose) => {
		const p = POSES[pose];
		/** Where the ankle is when the pedal stands at this angle. */
		const foot = (angle, pitch) => {
			const pedal = add(CRANK, turn([17.2, 0], angle));
			return sub(add(pedal, [0, -1.4]), turn([12, 14.4], pitch));
		};
		const farPitch = p.pitch + (p.stand ? 0 : 18);
		const neck = add(p.hip, turn([50, 0], -p.lean));
		return {
			...p,
			neck,
			shoulder: add(neck, turn([-6, 3], -p.lean)),
			skull: add(neck, p.up ? [6.4, -19] : turn([19, 0], -p.lean * 0.55 - 26)),
			nearFoot: p.stand ? [37, 19.4] : foot(p.crank, p.pitch),
			nearPitch: p.stand ? 0 : p.pitch,
			farFoot: foot(p.crank + 180, farPitch),
			farPitch
		};
	};
	/** What holds the bike indoors: a heavy flywheel on legs, a block and a mat. */
	const trainer = (c) =>
		fill('M-46 30H142C144 30 145 34 143 34H-47C-49 34 -48 30 -46 30z', '#2a2f3a') +
		line('M-44 31.300H140', '#5a6373', 0.8) +
		fill('M84 26C85 22 90 21 99 21C108 21 113 22 114 26L116 30.500H82z', '#3a4250') +
		line('M88 24.500C92 23 106 23 110 24.500', '#6c7789', 0.8) +
		fill(
			'M-34 30.500C-34 27.500 -31 26.500 -28 26L-8 21L4 6L12 21L28 26C31 26.500 34 27.500 34 30.500z',
			'#3a4250'
		) +
		line('M-28 28.500L-6 23M28 28.500L10 23', '#6c7789', 1) +
		dot([1, 5], 21, '#222833') +
		ring([1, 5], 17.5, 2, '#4d5868') +
		ring([1, 5], 11.5, 0.8, '#4d5868') +
		fill(
			'M-13 -5A17.500 17.500 0 0 1 3 -12.500L2 -7.500A12.500 12.500 0 0 0 -8.500 -2z',
			'#8fa0b5',
			'opacity=".5"'
		) +
		dot([1, 5], 6, c.kitDark) +
		line('M-3.500 1.500L-1.500 7L1 3L3.500 7L5.500 1.500', c.white, 1.1) +
		dot([22, 19], 1.4, '#6df0a0');
	/** The rider on the bike. `water` fills the bottles, `number` pins one to the jersey, `night` gives clear lenses. */
	const rider = (
		pose = 'steady',
		who = 'man',
		{ water = 0.5, lamp = false, number = false, night = false, indoor = false } = {}
	) => {
		const c = { ...WHO[who], night };
		const j = joints(pose);
		const b = bike(c, { crank: j.crank, water, lamp });
		const top = pose === 'easy' || pose === 'wait';
		/** An arm that reaches for the bars, with its hand on them. */
		const reach = (target, far) => {
			const from = add(j.shoulder, far ? [3.5, -0.5] : [0, 0]);
			const wrist = add(target, top ? [-5.4, -3.6] : j.low ? [-5, -2.6] : [-6.2, -2.2]);
			return (
				arm(from, wrist, c, far, { way: -1, watch: !far }) +
				(top
					? hand(wrist, 38, c, far, { glove: true })
					: j.low
						? onDrop(target, c, far)
						: onHood(target, c, far))
			);
		};
		/** An arm in the air, with an open hand. */
		const raised = (wrist, far) =>
			hand(wrist, far ? -112 : -58, c, far, { open: true, glove: true }) +
			arm(add(j.shoulder, far ? [-1, 0] : [1.4, 0]), wrist, c, far, { way: far ? 1 : -1 });
		const near = j.up ? raised(add(j.shoulder, [31, -47.5]), false) : reach(j.hand, false);
		const far = j.up
			? raised(add(j.shoulder, [-26, -50]), true)
			: reach(add(j.hand, [2.6, -1]), true);
		return `<g>${b.behind}${leg(j.hip, j.farFoot, j.farPitch, c, true)}${indoor ? trainer(c) + wheel(FRONT, c, false) : b.wheels}${j.up ? '' : far}${b.body}${b.drive}${j.up ? far : ''}${neckOf(j.neck, j.skull, c)}${head(j.skull, j.look, c)}${b.near}${seat(j.hip, c)}${leg(j.hip, j.nearFoot, j.nearPitch, c, false)}${torso(j.hip, j.neck, c, { round: j.round, number })}${collar(j.neck, j.skull, c)}${near}</g>`;
	};
	/** The shadow of rider and bike on the road, from the same joints. */
	const shadow = (pose) => {
		const j = joints(pose);
		/** Where the knee is above this foot. */
		const knee = (foot) => bend(j.hip, foot, 44.5, 43.5, 1);
		const [a, b] = [knee(j.nearFoot), knee(j.farFoot)];
		const hands = j.up
			? [add(j.shoulder, [31, -47]), add(j.shoulder, [-26, -50])]
			: [j.hand, j.hand];
		const s = 'currentColor';
		return `<g transform="matrix(1 0 -.42 -.115 14.280 37.910)" opacity=".26">${ring(REAR, 31.6, 4, s)}${ring(FRONT, 31.6, 4, s)}${line(`M0 0L41 7L82 -40M27 -45L80 -46M27 -45L41 7M0 0L29 -37M81 -46L99 0M21 -62L27 -45M81 -50L100 -56`, s, 4.5)}${line(`M6 -64H34`, s, 5)}${line(`M${at(j.hip)}L${at(a)}M${at(j.hip)}L${at(b)}`, s, 17)}${line(`M${at(a)}L${at(j.nearFoot)}L${at(add(j.nearFoot, [14, 10]))}M${at(b)}L${at(j.farFoot)}`, s, 9)}${line(`M${at(j.hip)}L${at(j.neck)}`, s, 23)}${line(hands.map((h) => `M${at(j.shoulder)}L${at(h)}`).join(''), s, 8.5)}${dot(j.skull, 13.5, s)}</g>`;
	};
	/** The runner's shadow, just before the foot lands. */
	const runShadow = () =>
		`<g transform="matrix(1 0 -.42 -.115 14.280 37.910)" opacity=".26">${line('M40 -58L82 -43L72 2L88 8M40 -58L31 -14L-7 6L-14 20', 'currentColor', 13)}${line('M40 -58L47 -106', 'currentColor', 22)}${line('M46 -100L22 -84L35 -62M46 -100L56 -78L71 -90', 'currentColor', 8)}${dot([52, -124], 13, 'currentColor')}</g>`;
	/** The bike alone, for a day at home. */
	const alone = (who = 'man', { water = 1, crank = 200 } = {}) => {
		const b = bike(WHO[who], { crank, water });
		return `<g>${b.behind}${b.wheels}${b.body}${b.drive}${b.near}</g>`;
	};
	/** The runner, the same person, between two steps. */
	const runner = (
		who = 'man',
		{ up = false, night = false, trail = false, number = false } = {}
	) => {
		const c = { ...WHO[who], night };
		const hip = [40, -58];
		const neck = add(hip, turn([49, 0], -82));
		const shoulder = add(neck, [-1, 5.4]);
		const skull = add(neck, [5, -18]);
		const farArm = up
			? hand(add(shoulder, [-24, -50]), -114, c, true, { open: true }) +
				arm(shoulder, add(shoulder, [-24, -50]), c, true, { way: 1 })
			: arm(shoulder, [71, -88], c, true, { way: -1 }) + hand([71, -88], -52, c, true);
		const nearArm = up
			? hand(add(shoulder, [29, -48]), -60, c, false, { open: true }) +
				arm(add(shoulder, [1.4, 0]), add(shoulder, [29, -48]), c, false, { way: -1, watch: true })
			: arm(shoulder, [35, -62.5], c, false, { way: -1, watch: true, lit: -1 }) +
				hand([35, -62.5], 40, c, false);
		/* A vest with two soft bottles, and light poles. */
		const pole = (from, to, far) =>
			line(`M${at(from)}L${at(to)}`, far ? c.metalDark : c.metal, 1.1) +
			line(`M${at(from)}L${at(mix(from, to, 0.1))}`, far ? c.carbonLight : c.carbon, 2.2) +
			line(`M${at(mix(from, to, 0.93))}L${at(to)}`, c.red, 1.6);
		const vest = trail
			? fill(
					'M42 -108C35 -107 30.500 -101 30.500 -91C30.500 -84 32 -78 34.500 -74.500C37 -73 40.500 -73.500 42 -75C40.500 -83 41 -98 44.500 -107z',
					c.red
				) +
				line('M33 -101C31.800 -94 32.300 -84 34.700 -77', c.redLight, 1.2) +
				line('M36.500 -104C35 -95 35 -84 37 -76', c.redDark, 0.9) +
				fill(
					'M44 -107.500C47.500 -103 51.500 -100 53.500 -94C54.500 -90 54 -86 52.500 -84L49 -85C50 -90 48.500 -95 44.500 -99C42.500 -101 41.500 -104 42 -107z',
					c.red
				) +
				fill(
					'M49.500 -96.500H54.500C55.200 -94 55.200 -88 54.500 -85.500H50C49.200 -88 49 -94 49.500 -96.500z',
					'#f4fbff'
				) +
				fill(
					'M49.300 -92H55C55 -89.500 54.800 -87 54.500 -85.500H50C49.400 -87.500 49.300 -89.500 49.300 -92z',
					c.drink
				) +
				line('M50.500 -97.500H53.500', c.ink, 1.6) +
				line('M36 -83C41 -81 48 -81.500 52.500 -84', c.redDark, 1.4)
			: '';
		const bib = number
			? fill('M44.500 -88L57.500 -86L55.500 -72L43 -74z', c.white) +
				line(
					'M47.500 -83L48.500 -77M51 -82.500C54.500 -83 54 -79.500 51.500 -79C54.500 -78.500 53.500 -75 50 -76',
					c.ink,
					1.3
				)
			: '';
		const poles = trail
			? [pole([71, -90], [90, 22], true), pole([35, -63], [-22, 24], false)]
			: ['', ''];
		return `<g>${poles[0]}${leg(hip, [-7, 5.4], 58, c, true, { run: true })}${farArm}${neckOf(neck, skull, c)}${head(skull, up ? -8 : 0, c, 'cap')}${seat(hip, c, true)}${leg(hip, [72, 0], -10, c, false, { run: true })}${torso(hip, neck, c, { round: 0, run: true })}${collar(neck, skull, c)}${vest}${bib}${poles[1]}${nearArm}</g>`;
	};

	/** A cat, curled up asleep. Its middle lies on [0, 0]. */
	const cat = (fur = '#f2a03d', dark = '#cf7a1f') =>
		fill(
			'M-11 4C-13 -3 -7 -8.400 1 -8.200C8 -8 12.400 -3.600 11.400 3C10.600 6.400 -9.600 6.800 -11 4z',
			fur
		) +
		inside(
			'M-11 4C-13 -3 -7 -8.400 1 -8.200C8 -8 12.400 -3.600 11.400 3C10.600 6.400 -9.600 6.800 -11 4z',
			line(
				'M1 -9Q3 -6.500 2.400 -4M5 -8.600Q7 -6 6.400 -3.600M8.800 -6.800Q10 -4.600 9.400 -2.600',
				dark,
				1.2
			)
		) +
		fill(
			'M-14.800 -1.600L-14.200 -6.200L-11.200 -3.800C-9.800 -4.200 -8.400 -4.200 -7 -3.800L-4.200 -6L-3.800 -1.400C-2.800 2.600 -5.400 5 -9.200 5C-13.200 5 -15.600 2.400 -14.800 -1.600z',
			fur
		) +
		line('M-12.400 .600Q-11.400 1.700 -10.400 .600M-8 .600Q-7 1.700 -6 .600', '#6b3a10', 0.7) +
		line('M10 4.400C4 7.600 -2 7 -5 4.800', dark, 3) +
		line('M10 3.800C4 7 -2 6.400 -5 4.200', fur, 2.4);
	/** Rest: lying in a hammock hung between [-34, -66] and [148, -64], a cat on the belly. */
	const lounger = (who = 'man') => {
		const c = WHO[who];
		const [hip, neck] = [
			[71, -25],
			[27, -41]
		];
		const shoulder = [31, -40];
		const skull = [10.5, -52];
		const farKnee = [108, -64];
		/** The ropes from one end of the hammock. */
		const rope = (x, y, ends) =>
			line(ends.map(([a, b]) => `M${x} ${y}L${a} ${b}`).join(''), '#fff3df', 0.9);
		const back =
			'M-6 -51C16 -40 36 -34 57 -34C78 -34 98 -39 120 -50C112 -30 88 -12 57 -12C26 -12 2 -30 -6 -51z';
		const front =
			'M-6 -51C14 -34 34 -26.500 57 -26.500C80 -26.500 100 -33.500 120 -50C115 -20 90 1 57 1C24 1 -1 -20 -6 -51z';
		/** A stripe on the cloth of the hammock. */
		const stripes = (y, color, w) =>
			line(
				`M-12 ${-52 + y}C12 ${-34 + y} 34 ${-26 + y} 57 ${-26 + y}C80 ${-26 + y} 102 ${-34 + y} 126 ${-52 + y}`,
				color,
				w,
				flat
			);
		const knee = [99, -39];
		return `<g>${rope(-34, -66, [
			[-6, -51],
			[-2, -46],
			[2, -42]
		])}${rope(148, -64, [
			[120, -50],
			[116, -44],
			[112, -39]
		])}${fill(back, '#c9812a')}${fill(
			blob([
				[-3, -48],
				[8, -58],
				[20, -52],
				[24, -40],
				[12, -36],
				[2, -40]
			]),
			'#fff3df'
		)}${arm([28, -43], [6, -45], c, true, { way: 1, one: 27, two: 25 })}${lower(farKnee, [115, -23], 8, c, true, 'bare')}${upper(hip, farKnee, c, true, true)}${neckOf(neck, skull, c)}${head(skull, -52, c, 'hair')}${seat(hip, c, true)}${upper(hip, knee, c, false, true)}${torso(hip, neck, c, { round: 0, run: true })}${collar(neck, skull, c)}<g transform="translate(55.500 -45.500) rotate(16)">${cat()}</g>${fill(front, '#fbb13c')}${inside(
			front,
			stripes(6, '#f0533f', 3.4) +
				stripes(11.6, '#fff3df', 2) +
				stripes(17, '#f0533f', 3.4) +
				fill(
					'M-10 -40C10 -10 34 -4 57 -4C84 -4 108 -12 124 -44L124 10L-10 10z',
					'#0d3338',
					'opacity=".12"'
				) +
				fold([20, -34], [30, -18], [36, -2], 1.4, '#cf7a1f', 'opacity=".7"') +
				fold([72, -26], [70, -14], [62, -1], 1.3, '#cf7a1f', 'opacity=".7"') +
				fold([88, -30], [84, -16], [74, -3], 1.1, '#cf7a1f', 'opacity=".6"')
		)}${line(
			wave([
				[-6, -51],
				[14, -36.6],
				[34, -28.6],
				[57, -26.5],
				[80, -28.6],
				[100, -36.6],
				[120, -50]
			]),
			'#fff3df',
			1.4
		)}${lower(knee, [103, 5], 34, c, false, 'bare')}${arm(shoulder, [41, 10], c, false, { way: -1, one: 28.5, two: 26, watch: true })}${hand([41, 10], 82, c, false)}</g>`;
	};

	return {
		WHO,
		cat,
		lounger,
		leaf,
		fold,
		wheel,
		bottle,
		bike,
		rider,
		shadow,
		runShadow,
		helmet,
		rideShoe,
		alone,
		runner,
		head,
		torso,
		leg,
		arm,
		hand,
		joints,
		inside,
		beside,
		wave,
		flow,
		cuffed,
		dot,
		ring,
		flat,
		POSES
	};
})();
