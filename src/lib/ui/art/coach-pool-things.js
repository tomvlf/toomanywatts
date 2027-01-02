// SPDX-License-Identifier: Apache-2.0
// What stands around the outdoor pool, in units of about one centimetre on a far deck: each on y = 0.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';

const { fill, line } = D;
const { dot, inside } = F;
const { range, box, group } = P;
/** The shadow on the ground, away from the sun. */
const shade = (x, rx, ry = rx * 0.2) =>
	`<ellipse cx="${x}" cy="1" rx="${rx}" ry="${ry}" fill="#3a2b4a" opacity=".16"/>`;

/** A person who stands, seen from the front; about 62 high. */
const person = (skin, hair, suit, more = '', her = false) =>
	shade(-9, 15) +
	// Legs, then the body, the arms and the head.
	line('M-3.600 -28L-4.200 -2M3.600 -28L4.600 -2', skin, 5) +
	line('M-4.600 -1H-7.500M5 -1H8', skin, 2.8) +
	fill(
		'M-8 -48C-9 -40 -6 -36 -6.500 -28H6.500C6 -36 9 -40 8 -48C4 -50.500 -4 -50.500 -8 -48z',
		skin
	) +
	(her
		? fill(
				'M-6.500 -45C-4 -42 4 -42 6.500 -45C7 -40 6 -36 7 -26C3 -23 -3 -23 -7 -26C-6 -36 -7 -40 -6.500 -45z',
				suit
			)
		: fill('M-7 -30H7L8 -19H1.200L0 -24L-1.200 -19H-8z', suit)) +
	line('M-8 -46.500L-12 -36L-9.500 -27M8 -46.500L12.500 -37L10 -28', skin, 3.6) +
	line('M0 -51V-48', skin, 4) +
	dot([0, -56], 5.6, skin) +
	(her
		? fill(
				'M-6 -55C-7 -64 7 -64 6 -55C6.500 -50 7 -48 6 -46C4 -50 4.500 -54 3 -58C0 -57 -3 -57 -4.500 -58C-5 -54 -4.500 -50 -6 -46C-7 -48 -6.500 -50 -6 -55z',
				hair
			)
		: fill('M-6 -56C-6.500 -64 6.500 -64 6 -56C4 -59 -3 -59.500 -6 -56z', hair)) +
	more;
/** A parasol with eight panels over two loungers, one with somebody on it. */
const parasol = (a, b, towel, lies) => {
	const roof =
		'M-46 -66C-38 -90 -14 -99 0 -99C14 -99 38 -90 46 -66C40 -61 33 -61 29 -65C23 -60 13 -60 9 -64.500C5 -61 -5 -61 -9 -64.500C-13 -60 -23 -60 -29 -65C-33 -61 -40 -61 -46 -66z';
	/** A lounger with its back up; the feet point to the pool. */
	const bed = (x, cloth) =>
		line(`M${x - 24} -1V-9M${x + 14} -1V-9`, '#dfe8ea', 2.4) +
		fill(
			`M${x - 28} -13H${x + 12}L${x + 31} -28L${x + 34} -25L${x + 15} -8H${x - 28}z`,
			'#ffffff'
		) +
		fill(
			`M${x - 26} -14.500H${x + 12}L${x + 30} -29L${x + 32} -27L${x + 13.5} -11.500H${x - 26}z`,
			cloth
		);
	return (
		shade(-14, 62, 10) +
		line('M0 0V-97', '#e9eef0', 3.2) +
		bed(-34, towel) +
		bed(32, b) +
		(lies
			? line('M8 -17H25L42 -19', lies, 5) +
				line('M6 -19L16 -23L27 -17.500', lies, 4.6) +
				fill('M27 -20L46 -32L52 -26L40 -14H28z', lies) +
				fill('M25 -21L34 -20L33 -13.500H25z', a) +
				dot([54, -34], 5.6, lies) +
				fill('M50 -37C50 -44 62 -42 60 -33C57 -36 54 -38 50 -37z', '#3a2e2a') +
				line('M52.500 -33.500H59', '#1b2a30', 2.2)
			: '') +
		fill(roof, a) +
		inside(
			roof,
			fill(
				'M-46 -60L-4 -99H0L-20 -60zM-9 -58L-1 -99H1L9 -58zM20 -60L1 -99H5L47 -60L60 -40H20z',
				b
			) + fill('M16 -100C34 -92 42 -76 44 -58H60V-104z', '#3a2b4a', 'opacity=".12"')
		) +
		dot([0, -100], 2.6, '#ffffff')
	);
};
/** The lifeguard on a high chair, with a ring and a small roof. */
const guard = () =>
	shade(-12, 34, 7) +
	line('M-20 0L-11 -70M22 0L13 -70M-17 -24H19M-15 -42H17', '#ffffff', 4.4) +
	fill('M-16 -74H18V-68H-16z', '#e5482f') +
	line('M-13 -74V-132M15 -74V-132', '#ffffff', 2.6) +
	line('M-4 -78L-9 -58L-7 -42M6 -78L11 -58L9 -42', '#e0a884', 5) +
	fill('M-9 -84H11L12 -73H-10z', '#e5482f') +
	fill('M-10 -106C-4 -110 6 -110 12 -106L11 -83H-9z', '#ffd23f') +
	line('M-10 -104L-16 -93L-6 -86M12 -104L18 -93L8 -86', '#e0a884', 4) +
	dot([1, -115], 6.6, '#e0a884') +
	fill('M-6.500 -116C-6 -125 8 -125 8.500 -116L12 -114.500H-6.500z', '#e5482f') +
	fill('M-26 -130L1 -147L28 -130z', '#e5482f') +
	fill('M-9 -130L1 -147L11 -130z', '#ffffff') +
	'<circle cx="1" cy="-30" r="10" fill="none" stroke="#e5482f" stroke-width="5"/>' +
	'<circle cx="1" cy="-30" r="10" fill="none" stroke="#ffffff" stroke-width="5" stroke-dasharray="7.850 7.850"/>';
/** The kiosk with ice cream. */
const kiosk = () =>
	shade(-16, 78, 11) +
	fill(box(-58, -78, 116, 78), '#fffaf0') +
	fill(box(34, -78, 24, 78), '#dfe5e2') +
	fill(box(-46, -66, 80, 34), '#1d5d78') +
	fill('M-34 -32V-50C-34 -56 -22 -56 -22 -50V-32z', '#f0533f') +
	dot([-28, -58], 5.6, '#fbdcc1') +
	fill('M-34 -60C-33 -67 -23 -67 -22 -60z', '#ffffff') +
	fill(box(-50, -34, 90, 6), '#e0a95c') +
	fill(range(5, (i) => box(-52 + i * 22, -22, 11, 22)).join(''), '#9be0da') +
	range(8, (i) =>
		fill(
			`M${-66 + i * 16.5} -84H${-49.5 + i * 16.5}V-66C${-52 + i * 16.5} -60 ${-63.5 + i * 16.5} -60 ${-66 + i * 16.5} -66z`,
			i % 2 ? '#ffffff' : '#f0533f'
		)
	).join('') +
	fill('M-66 -84L-54 -98H54L66 -84z', '#c93a2c') +
	// A giant cone on the roof.
	fill('M-11 -118L0 -90L11 -118z', '#e0a95c') +
	line('M-7 -113L3 -100M7 -113L-3 -100', '#b97a33', 1.6) +
	dot([-6, -122], 8, '#ff9fb5') +
	dot([7, -122], 8, '#fff3dc') +
	dot([0, -132], 8, '#8fe0cf') +
	line('M3 -138L9 -146', '#e5482f', 2.4);
/** The water slide: a tower with a blue chute that winds down. */
const slide = () => {
	const way =
		'M34 -150C-30 -160 -96 -138 -84 -112C-74 -90 20 -104 22 -76C24 -52 -96 -66 -104 -34C-108 -18 -96 -8 -78 -6';
	return (
		shade(-40, 110, 14) +
		line('M-62 0V-104M-20 0V-96M-90 0V-36M0 0V-70', '#e6eef0', 5) +
		line('M34 0V-176M74 0V-176', '#ffffff', 6) +
		line(range(9, (i) => `M34 ${-12 - i * 17}H74`).join(''), '#cfdbe0', 4) +
		fill(box(28, -156, 52, 7), '#fbb13c') +
		line('M34 -172H74', '#fbb13c', 4) +
		fill('M24 -178L54 -204L84 -178z', '#f0533f') +
		fill('M44 -178L54 -204L64 -178z', '#ffffff') +
		line(way, '#0f6f9c', 21) +
		line(way, '#2fa6d6', 16) +
		line(way, '#a5e3f2', 6) +
		// Somebody halfway down, with the arms up.
		fill('M-34 -117L-24 -117L-20 -98H-36z', '#e0a884') +
		line('M-33 -115L-42 -128M-25 -115L-17 -129', '#e0a884', 4) +
		dot([-29, -123], 6, '#e0a884') +
		fill('M-35 -124C-35 -132 -23 -132 -23 -124z', '#6b3a2a')
	);
};
/** A ladder out of the water: two bent rails; it stands on the edge. */
const ladder = () =>
	line('M-9 8V-14C-9 -30 10 -30 10 -14V0M7 8V-12C7 -28 26 -28 26 -12V0', '#7f98a3', 4.6) +
	line('M-9 8V-14C-9 -30 10 -30 10 -14V0M7 8V-12C7 -28 26 -28 26 -12V0', '#f4fafb', 2.6);
/** The start block of one lane. */
const block = () =>
	fill('M-17 0L-13 -24H13L17 0z', '#e7eff1') +
	fill('M5 0L4 -24H13L17 0z', '#c6d5da') +
	fill('M-20 -33L-16 -25H16L20 -33z', '#1f6fa8') +
	fill('M-20 -37H20V-32H-20z', '#2f8fd0') +
	line('M-9 -16H8M-10 -8H9', '#9db6bf', 2);
/** The board at the finish with the distance in lights. */
const board = (digits) => {
	// The seven strokes of a digit, in the usual order a to g.
	const bars = ['M0 0H10', 'M10 0V10', 'M10 10V20', 'M0 20H10', 'M0 10V20', 'M0 0V10', 'M0 10H10'];
	const on = {
		0: 'abcdef',
		1: 'bc',
		2: 'abged',
		3: 'abgcd',
		4: 'fgbc',
		5: 'afgcd',
		6: 'afgedc',
		7: 'abc',
		8: 'abcdefg',
		9: 'abfgcd'
	};
	return (
		line('M-46 0V-90M46 0V-90', '#dfe8ea', 6) +
		fill(box(-70, -140, 140, 54), '#0e3242') +
		line('M-70 -140H70V-86H-70z', '#ffffff', 4) +
		[...digits]
			.map((n, i) =>
				group(
					-50 + i * 29,
					-128,
					1.5,
					line([...on[n]].map((c) => bars['abcdefg'.indexOf(c)]).join(''), '#ffc23d', 2.8)
				)
			)
			.join('')
	);
};
/** A towel on the grass with a bag, or with two people on it. */
const towel = (a, b, people) =>
	fill('M-40 0L-28 -15H34L44 0z', a) +
	fill('M-25 0L-16 -15H-4L-10 0zM8 0L8 -15H20L24 0z', b) +
	(people
		? group(-10, -5, 0.62, person('#e8b48e', '#3a2e2a', '#1d8388')) +
			group(16, -6, 0.58, person('#a8704f', '#2a1f1c', '#fbb13c', '', true))
		: fill('M26 -9C26 -17 40 -17 40 -9V0H26z', '#f0533f') + dot([-20, -8], 6, '#fbb13c'));

/** What stands around the outdoor pool. */
export const POOLTHINGS = { person, parasol, guard, kiosk, slide, ladder, block, board, towel };
