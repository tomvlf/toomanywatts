// SPDX-License-Identifier: Apache-2.0
// The things in the Athlete room: the bottle with your form, a plant, and on a wide screen your gear
// on the wall. Each is drawn with [0, 0] where it stands or hangs, in centimetres.
import { D } from './draw.js';
import { P } from './places.js';
import { gradient } from './room-views.js';

const { fill, line, n, at, id, dice } = D;
const { range, group, box } = P;

/** The heart on your chest. */
export const heart = (defs) => {
	const name = id('heart');
	defs.push(
		`<radialGradient id="${name}" cx=".34" cy=".26" r=".85"><stop offset="0" stop-color="#ff8f76"/><stop offset=".45" stop-color="#f0533f"/><stop offset="1" stop-color="#b92d25"/></radialGradient>`
	);
	const shape =
		'M0 5.600C-4.800 2.400 -6 -.200 -6 -2.400A3.150 3.150 0 0 1 0 -3.500A3.150 3.150 0 0 1 6 -2.400C6 -.200 4.800 2.400 0 5.600z';
	return (
		fill(shape, '#5d1410', 'opacity=".3" transform="translate(.700 1)"') +
		fill(shape, `url(#${name})`) +
		line('M-4.300 -2.300C-4.200 -3.700 -3.300 -4.400 -2.300 -4.400', '#ffd3c7', 1.2) +
		`<circle cx="-4.200" cy="-.400" r=".560" fill="#ffd3c7"/>`
	);
};

/** The bottle; `full` is the water in it, from 0 to 1. */
export const bottle = (full, defs) => {
	const shape =
		'M-5.200 -1.400Q-5.200 0 -3.800 0H3.800Q5.200 0 5.200 -1.400V-8.600C5.200 -10 4.300 -10.600 4.300 -11.700S5.200 -13.400 5.200 -14.800V-16C5.200 -18 4 -18.600 3 -18.600H-3C-4 -18.600 -5.200 -18 -5.200 -16V-14.800C-5.200 -13.400 -4.300 -12.800 -4.300 -11.700S-5.200 -10 -5.200 -8.600z';
	const cut = id('bottle');
	const top = -0.8 - 16.6 * full;
	defs.push(`<clipPath id="${cut}"><path d="${shape}"/></clipPath>`);
	/** A tone that runs from left to right. */
	const across = (...stops) => gradient(defs, stops, [0, 0, 1, 0]);
	return (
		fill(shape, across([0, '#e6f3f8'], [0.35, '#ffffff'], [1, '#bcd6e2'])) +
		`<g clip-path="url(#${cut})"><rect x="-6" y="${n(top)}" width="12" height="20" fill="${across([0, '#2f8be0'], [0.3, '#4fb0f5'], [1, '#0f5cb4'])}"/><ellipse cx="0" cy="${n(top)}" rx="5.300" ry=".900" fill="#a9dcff"/>` +
		`<rect x="2.600" y="-19" width="3" height="20" fill="#0d3338" opacity=".14"/></g>` +
		line('M-3.500 -3V-8.400M-3.500 -14.600V-16', '#fff', 1.1, 'opacity=".85"') +
		line('M1.600 -3.500H3.600M1.600 -6H3.600M1.600 -14.500H3.600', '#fff', 0.5, 'opacity=".8"') +
		fill(
			'M-3.700 -18.200V-20.400Q-3.700 -21.200 -2.900 -21.200H2.900Q3.700 -21.200 3.700 -20.400V-18.200z',
			across([0, '#3c5560'], [0.3, '#5d7782'], [1, '#1c2f38'])
		) +
		fill(
			'M-1.500 -21.200V-23.200Q-1.500 -24 -.700 -24H.700Q1.500 -24 1.500 -23.200V-21.200z',
			across([0, '#f6b53d'], [0.4, '#ffd07a'], [1, '#d98a1d'])
		)
	);
};

/** A tall plant in a pot, `high` cm above the floor. */
export const plant = (high, { pot, leaf }, defs) => {
	const roll = dice(14);
	/** One big leaf from its stem at [x, y], pointing at an angle. */
	const blade = (x, y, long, angle, front) => {
		const w = long * 0.36;
		const left = `M0 0C${at([-w * 0.9, -long * 0.18])} ${at([-w * 1.1, -long * 0.66])} 0 ${n(-long)}`;
		const right = `M0 0C${at([w * 0.9, -long * 0.18])} ${at([w * 1.1, -long * 0.66])} 0 ${n(-long)}`;
		const light = angle < 0;
		return (
			`<g transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)})">` +
			fill(`${left}z`, light ? leaf[front ? 3 : 2] : leaf[front ? 1 : 0]) +
			fill(`${right}z`, light ? leaf[front ? 2 : 1] : leaf[front ? 2 : 1]) +
			line(`M0 0V${n(-long * 0.94)}`, leaf[4], 0.5, 'opacity=".7"') +
			line(
				range(5, (i) => {
					const y0 = -long * (0.2 + i * 0.14);
					const reach = w * 0.62 * Math.sin(Math.PI * (0.3 + i * 0.13));
					return `M0 ${n(y0)}L${n(-reach)} ${n(y0 - long * 0.12)}M0 ${n(y0)}L${n(reach)} ${n(y0 - long * 0.12)}`;
				}).join(''),
				leaf[4],
				0.3,
				'opacity=".45"'
			) +
			'</g>'
		);
	};
	const stems = range(13, (i) => {
		const t = i / 12;
		const side = i % 2 ? 1 : -1;
		const y = -30 - (high - 62) * t;
		const out = side * (7 + 20 * Math.sin(Math.PI * (0.16 + t * 0.72))) * (0.85 + roll() * 0.3);
		return {
			from: [side * 1.4 * (1 - t), y + 16],
			x: out,
			y: y - 4 - 4 * roll(),
			angle: side * (82 - 66 * t) + (roll() - 0.5) * 16,
			long: 25 - 5 * t + roll() * 4,
			front: i % 3 !== 0
		};
	});
	return (
		`<ellipse cx="6" cy="1" rx="25" ry="4" fill="#0d2230" opacity=".22"/>` +
		line(`M0 -24C-2 -50 2 -70 0 ${n(-high + 26)}`, leaf[0], 2.2) +
		[false, true]
			.map((front) =>
				stems
					.filter((s) => s.front === front)
					.map(
						(s) =>
							line(`M${at(s.from)}Q${at([s.x * 0.4, s.y + 2])} ${at([s.x, s.y])}`, leaf[1], 1) +
							blade(s.x, s.y, s.long, s.angle, front)
					)
					.join('')
			)
			.join('') +
		blade(0, -high + 28, 26, 4, true) +
		`<ellipse cx="0" cy="-28" rx="15.500" ry="3" fill="#4a3324"/>` +
		fill(
			'M-16.500 -28C-16.500 -25.500 16.500 -25.500 16.500 -28L13 -1.500C12.500 .800 -12.500 .800 -13 -1.500z',
			gradient(
				defs,
				[
					[0, pot[1]],
					[0.3, pot[0]],
					[1, pot[2]]
				],
				[0, 0, 1, 0]
			)
		) +
		line('M-15.700 -22.500C-13 -20.300 13 -20.300 15.700 -22.500', '#fff', 1.6, 'opacity=".55"')
	);
};

/** A board on the wall with three wooden pegs; gear hangs from them. */
const rail = (w, wood) =>
	fill(box(-w / 2 + 1.5, 1.5, w, 6), '#0d2230', 'opacity=".14"') +
	`<rect x="${n(-w / 2)}" y="-3" width="${n(w)}" height="7" rx="1.600" fill="${wood[0]}"/><rect x="${n(-w / 2)}" y="1.800" width="${n(w)}" height="2.200" rx="1.100" fill="${wood[1]}"/>`;
/** A wooden peg in the wall that something hangs from. */
const peg = (x, wood) =>
	`<circle cx="${n(x + 0.6)}" cy="1.400" r="2.300" fill="#0d2230" opacity=".25"/><circle cx="${n(x)}" cy=".500" r="2.200" fill="${wood[1]}"/><circle cx="${n(x - 0.5)}" cy="0" r="1.400" fill="${wood[2]}"/>`;
/** A medal on its ribbon. */
const medal = (x, long, ribbon, defs, metal = ['#ffe08a', '#f2b233', '#b97a16']) => {
	const y = long + 5;
	return (
		fill(`M${n(x - 1)} 0L${n(x - 3.6)} 0L${n(x - 1.2)} ${long}H${n(x + 1.2)}z`, ribbon[1]) +
		fill(`M${n(x + 1)} 0L${n(x + 3.6)} 0L${n(x + 1.2)} ${long}H${n(x - 1.2)}z`, ribbon[0]) +
		`<circle cx="${n(x + 0.8)}" cy="${y + 0.9}" r="5.200" fill="#0d2230" opacity=".18"/><circle cx="${x}" cy="${y}" r="5.200" fill="${gradient(
			defs,
			[
				[0, metal[0]],
				[0.5, metal[1]],
				[1, metal[2]]
			],
			[0, 0, 1, 1]
		)}"/><circle cx="${x}" cy="${y}" r="3.700" fill="none" stroke="${metal[2]}" stroke-width=".500" opacity=".7"/>` +
		fill(
			`M${x} ${y - 2.6}l.8 1.7 1.800.2-1.300 1.300.3 1.800-1.600-.9-1.600.9.3-1.800-1.300-1.300 1.800-.2z`,
			metal[0]
		)
	);
};
/** A towel over a peg. */
const towel = (x, [a, b, dark]) =>
	fill(
		`M${x - 11} 42C${x - 12} 26 ${x - 7} 12 ${x - 1.5} 0H${x + 1.5}C${x + 7} 12 ${x + 12} 26 ${x + 11} 44C${x + 6} 46 ${x + 3} 43 ${x} 45C${x - 4} 47 ${x - 7} 44 ${x - 11} 42z`,
		a
	) +
	fill(
		`M${x + 1.5} 0C${x + 7} 12 ${x + 12} 26 ${x + 11} 44C${x + 8} 45.400 ${x + 6} 44.600 ${x + 4} 44.400C${x + 5} 26 ${x + 3} 12 ${x} 2z`,
		dark,
		'opacity=".35"'
	) +
	fill(
		`M${x - 11.4} 33C${x - 6} 35 ${x + 5} 35 ${x + 11.5} 34V38.500C${x + 5} 39.500 ${x - 6} 39.500 ${x - 11.2} 37.500z`,
		b
	) +
	line(
		`M${x - 4} 40C${x - 5} 28 ${x - 3} 16 ${x - 0.8} 5M${x + 3.5} 41C${x + 4} 28 ${x + 3} 16 ${x + 1} 6`,
		dark,
		0.7,
		'opacity=".5"'
	);

/** What hangs on the wall for a sport, about 84 cm wide and 75 cm high. */
export const gear = (sport, { wood, ribbon, cloth }, defs) => {
	const things = {
		ride: () => {
			const r = 31;
			/** The wheel hangs from the middle peg. */
			const wheel =
				`<circle cx="2.200" cy="${r + 3}" r="${r}" fill="none" stroke="#0d2230" stroke-width="3.400" opacity=".14"/>` +
				line(
					range(24, (i) => {
						const a = (i / 24) * 2 * Math.PI;
						const b = a + (i % 2 ? 0.5 : -0.5);
						return `M${at([1.9 * Math.cos(b), r + 1.9 * Math.sin(b)])}L${at([27.6 * Math.cos(a), r + 27.6 * Math.sin(a)])}`;
					}).join(''),
					'#8ea5ad',
					0.45
				) +
				`<circle cx="0" cy="${r}" r="28.200" fill="none" stroke="#34464f" stroke-width="3.400"/><circle cx="0" cy="${r}" r="31" fill="none" stroke="#1b282f" stroke-width="2.600"/>` +
				line(`M${at([-22, r - 21.8])}A31 31 0 0 1 ${at([-4, r - 30.8])}`, '#6c838d', 0.9) +
				line(`M${at([-20, r - 20])}A28.200 28.200 0 0 1 ${at([-6, r - 27.6])}`, '#f0533f', 1.5) +
				line(`M${at([20, r + 20])}A28.200 28.200 0 0 1 ${at([6, r + 27.6])}`, '#f0533f', 1.5) +
				`<circle cx="0" cy="${r}" r="3.200" fill="#34464f"/><circle cx="-.500" cy="${r - 0.5}" r="1.500" fill="#c7d5da"/>`;
			return (
				medal(-38, 24, ribbon, defs) +
				medal(-27.5, 15, ['#f0533f', '#c93a2c'], defs, ['#f4f7fa', '#c3ced6', '#8795a0']) +
				`<g transform="translate(14 1)">${wheel}</g>`
			);
		},
		run: () => {
			/** One shoe that hangs by its laces with the toe down. */
			const shoe = (x, y, turn, back) =>
				`<g transform="translate(${x} ${y}) rotate(${turn}) scale(${back ? 1.05 : 1.15})">` +
				fill(
					'M-3 -1C-4 -6 -2 -9 2 -9C5 -9 6 -6.500 8 -5C12 -3.500 18 -3 20 .500C20.500 2 20 3 19 3H-2C-3.500 3 -3.300 1 -3 -1z',
					back ? '#c93a2c' : '#f0533f'
				) +
				fill(
					'M-3 1.500C4 3 12 1 20.300 1.500C20.600 4.500 20 5.400 18 5.400H-1.500C-3.600 5.400 -3.500 3.500 -3 1.500z',
					'#fffaf0'
				) +
				fill('M-1.500 5.400H18L17 6.600H-.500z', '#3c5560') +
				line(
					'M7 -5.200L9.500 -1.500M9.500 -4.200L12 -.800M12 -3.600L14.200 -.400',
					'#fffaf0',
					0.9
				) +
				line('M1 -1.500C4 -3.500 6 -1 9 .500', '#fffaf0', 1.3) +
				'</g>';
			return (
				medal(-36, 26, ribbon, defs) +
				medal(-25, 16, ['#f0533f', '#c93a2c'], defs, ['#f4f7fa', '#c3ced6', '#8795a0']) +
				medal(-14, 31, ['#f2b233', '#d98a1d'], defs, ['#f0c29a', '#cf8a52', '#8f5326']) +
				line('M18 0C14 8 13 12 14 17M18 0C23 8 27 15 28 22', '#fffaf0', 1) +
				shoe(28, 26, 64, true) +
				shoe(13, 21, 78, false)
			);
		},
		swim: () =>
			towel(-28, cloth) +
			/* The bright float a swimmer pulls along in open water. */
			line('M6 0C5 6 5 9 6 13M6 0C8 6 8 9 7 13', '#34464f', 0.9) +
			`<rect x="-4.500" y="13" width="23" height="31" rx="10" transform="rotate(-4 7 28)" fill="${gradient(
				defs,
				[
					[0, '#ffa77d'],
					[0.35, '#f5713f'],
					[1, '#c4431f']
				],
				[0, 0, 1, 0]
			)}"/>` +
			line(
				'M-4 26C2 28.500 12 28.300 18.700 25.500M-3.600 34C3 36.500 13 36 19 33.300',
				'#c4431f',
				0.8,
				'opacity=".7"'
			) +
			line('M0 18.500V23', '#ffe0d0', 1.6) +
			medal(36, 24, ribbon, defs),
		row: () => {
			/** One oar that lies across the other on two hooks. */
			const oar = (turn) =>
				`<g transform="translate(2 34) rotate(${turn})"><path d="M-54 1.200H54" stroke="#0d2230" stroke-width="2" opacity=".14" transform="translate(1 2)"/>` +
				line('M-42 0H42', '#2c3d47', 2) +
				line('M-42 -.600H42', '#6c838d', 0.5) +
				line('M30 0H42', '#f0533f', 2.8) +
				fill('M-38 -1.200L-45 -4.600H-63V4.600H-45L-38 1.200z', '#f0533f') +
				fill('M-38 0H-63V4.600H-45L-38 1.200z', '#c93a2c', 'opacity=".55"') +
				fill('M-50 -4.600H-55V4.600H-50z', '#fffaf0') +
				'</g>';
			return oar(24) + oar(156) + medal(2, 14, ribbon, defs);
		}
	};
	const pegs = { ride: [-38, -27.5, 14], run: [-36, -25, -14, 18], swim: [-28, 6.5, 36], row: [2] }[
		sport
	];
	return (
		rail(sport === 'row' ? 30 : 92, wood) +
		group(0, 1, 1, things[sport]()) +
		pegs.map((x) => peg(x, wood)).join('')
	);
};
