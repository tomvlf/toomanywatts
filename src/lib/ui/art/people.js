// SPDX-License-Identifier: Apache-2.0
// The same rider and runner as in figures.js, now from behind and from the front, and the people the
// other pages of the app need. From behind the units are those of the bike: hubs on y = 0, ground on
// y = 34, the middle of the bike on x = 0. From the front the soles stand on y = 0. Load after
// figures.js.
// Copied from docs/prototypes/home/people.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
export const B = (() => {
	const { add, turn, fill, line, at } = D;
	const { WHO, inside, dot } = F;
	/** The same art on the other side. */
	const other = (art) => `<g transform="scale(-1 1)">${art}</g>`;

	/** The bike packed for a holiday: bags, a rolled mat and a straw hat on the saddle. */
	const packed = (who = 'man') => {
		const c = WHO[who];
		/** One travel bag with its lid and strap. */
		const bag = (x, y, w, h, color, dark, light) =>
			fill(
				`M${x} ${y + 3}Q${x} ${y} ${x + 3} ${y}H${x + w - 3}Q${x + w} ${y} ${x + w} ${y + 3}L${x + w - 1.5} ${y + h - 4}Q${x + w - 2} ${y + h} ${x + w - 6} ${y + h}H${x + 6}Q${x + 2} ${y + h} ${x + 1.5} ${y + h - 4}z`,
				color
			) +
			fill(
				`M${x + w * 0.66} ${y}H${x + w - 3}Q${x + w} ${y} ${x + w} ${y + 3}L${x + w - 1.5} ${y + h - 4}Q${x + w - 2} ${y + h} ${x + w - 6} ${y + h}H${x + w * 0.62}z`,
				dark
			) +
			fill(
				`M${x - 0.8} ${y + 2.5}Q${x - 0.5} ${y - 1.6} ${x + 4} ${y - 1.6}H${x + w - 4}Q${x + w + 0.5} ${y - 1.6} ${x + w + 0.8} ${y + 2.5}L${x + w} ${y + h * 0.3}Q${x + w / 2} ${y + h * 0.42} ${x} ${y + h * 0.3}z`,
				light
			) +
			line(
				`M${x + w * 0.28} ${y + h * 0.18}V${y + h * 0.56}M${x + w * 0.72} ${y + h * 0.18}V${y + h * 0.56}`,
				c.ink,
				1.3
			) +
			line(`M${x + w * 0.28} ${y + h * 0.5}v.1M${x + w * 0.72} ${y + h * 0.5}v.1`, c.metal, 2.4);
		return (
			F.alone(who, { water: 1 }) +
			/* The rack and what lies on it. */
			line('M-14 -40H20M0 0L-9 -40M2 0L14 -40', c.carbon, 1.5) +
			fill('M-16 -51C-19 -51 -19 -41 -16 -41H15C18 -41 18 -51 15 -51z', '#3fae8c') +
			line('M-16 -49.500H15', '#7ddcb9', 1.2) +
			dot([15.5, -46], 5, '#2c8268') +
			F.ring([15.5, -46], 2.8, 0.9, '#7ddcb9') +
			line('M-9 -51V-41M7 -51V-41', c.ink, 1.3) +
			bag(-20, -37, 36, 33, '#fbb13c', '#dd8a1c', '#ffcf74') +
			bag(82, -26, 25, 25, '#fbb13c', '#dd8a1c', '#ffcf74') +
			bag(90, -60, 17, 15, '#3d5f8f', '#2b456b', '#5a80b5') +
			/* The hat. */
			fill('M2 -66C8 -71 32 -71 38 -66C32 -63.500 8 -63.500 2 -66z', '#e3b064') +
			fill('M10 -68C10 -77 30 -77 30 -68C24 -66.500 16 -66.500 10 -68z', '#f3cb86') +
			line('M10.200 -69.500C16 -67.800 24 -67.800 29.800 -69.500', c.red, 2)
		);
	};
	/** A fan on a stand, blowing to the right. */
	const fan = (body = '#fff3ea', dark = '#8f2412', blade = '#ffc2ae') =>
		fill('M-13 34C-13 30 13 30 13 34z', dark) +
		line('M0 31V-28', dark, 2.6) +
		dot([0, -46], 21, body, 'opacity=".25"') +
		fill(
			[0, 120, 240]
				.map((d) => {
					/** A point of the fan's blade, turned along with it. */
					const p = (x, y) => at(add([0, -46], turn([x, y], d)));
					return `M${p(0, 0)}C${p(8, -4)} ${p(16, -10)} ${p(13, -17)}C${p(4, -20)} ${p(-3, -10)} ${p(0, 0)}z`;
				})
				.join(''),
			blade
		) +
		F.ring([0, -46], 21, 1.8, dark) +
		F.ring([0, -46], 14, 0.7, dark) +
		line(
			[15, 45, 75, 105, 135, 165]
				.map(
					(d) => `M${at(add([0, -46], turn([21, 0], d)))}L${at(add([0, -46], turn([-21, 0], d)))}`
				)
				.join(''),
			dark,
			0.6
		) +
		dot([0, -46], 3.6, dark);
	/** The cat, sitting on y = 0 and looking up at somebody on its right; about 32 cm high. */
	const catSits = (fur = '#f2a03d', dark = '#cf7a1f', light = '#ffd9a0') => {
		const body =
			'M-8.600 .600C-14 -6.500 -12.400 -15 -6.800 -20C-3 -23.400 3.400 -24 6.600 -20.400C9.600 -17 9.400 -11 9.200 -6L10 .600z';
		const face =
			'M1.200 -24.500C.600 -28.500 2.600 -31.800 6.200 -33C9.800 -34.200 13.400 -32.800 14.800 -30C16.200 -28.600 16.400 -26.800 15 -25.600C13.800 -21.400 10.400 -19 6.800 -19.400C3.800 -19.800 1.600 -21.600 1.200 -24.500z';
		return (
			// The tail lies round it on the floor.
			line(
				'M-8 -1.600C-14 .400 -19 -1.400 -20.500 -5C-21.500 -8 -20 -10.500 -17.600 -10.500',
				dark,
				3.8
			) +
			line(
				'M-8 -2C-14 0 -18.600 -1.800 -20 -5.200C-20.800 -7.800 -19.600 -10 -17.700 -10.200',
				fur,
				3
			) +
			line('M-18.800 -9.800L-20.600 -8M-17 -1.700L-17.600 .100M-13.500 -.700L-13.800 1', dark, 1) +
			fill(body, fur) +
			inside(
				body,
				line(
					'M-14 -13Q-9 -13.500 -6 -10.500M-13.500 -17.500Q-7 -18 -3.500 -15M-10 -21.500Q-3 -21.500 0 -18.500',
					dark,
					1.7
				) +
					fill('M5.500 -22C11 -19 11 -8 9.500 -3L6.600 -4C7.600 -10 7 -17 3.600 -20z', light) +
					line('M-11 1C-13 -8 -6 -13.500 -1 -10', dark, 1.1)
			) +
			fill('M-8.600 .600C-10 -8 -4 -11.500 0 -8.500C3 -6 3.500 -2.500 3 .600z', fur) +
			line('M-6.400 -9C-2 -11.300 3.600 -7 3 -1', dark, 0.9) +
			fill('M-4 -1.900H3.800C5.900 -1.900 5.900 .600 3.800 .600H-4z', fur) +
			// The front legs.
			line('M6 -13C6.600 -8 6.200 -4 6.800 -1.200', dark, 3.6) +
			line('M8 -14C9 -9 8.600 -4 9.200 -1.200', fur, 3.6) +
			fill('M7.200 -2H11C13.200 -2 13.200 .800 11 .800H7.200z', light) +
			// The ears and the head, tilted up.
			fill('M2 -28L-1.600 -35.500L6 -32.600z', dark) +
			fill('M4.400 -31.500L3.600 -39.200L10.400 -33.600z', fur) +
			fill('M5.400 -32.800L5 -37L8.800 -33.800z', '#f7c7b0') +
			fill(face, fur) +
			inside(
				face,
				line(
					'M2 -31.500L5.600 -29.200M.500 -28.500L4.200 -27.200M8.200 -34.500L8.800 -31.200M11 -34L10.600 -31.200',
					dark,
					1.1
				) +
					fill(
						'M10.600 -27.500C12.500 -29.500 16 -29.600 17.500 -27C17 -23 13 -20 9.500 -20.500C8.600 -23 9 -25.800 10.600 -27.500z',
						light
					)
			) +
			fill('M14.600 -29.600L16.200 -28.900C16.300 -28 15.600 -27.500 14.900 -27.700z', '#a8464a') +
			// An eye that looks up.
			`<ellipse rx="1.200" ry="1.500" transform="translate(10.600 -29.400) rotate(24)" fill="#3a2413"/>` +
			dot([11.1, -30], 0.45, '#fff') +
			line('M9 -30.700C9.700 -31.500 11.200 -31.700 12.300 -31', dark, 0.7) +
			line('M12.500 -25.500L6.500 -26.500M12.500 -24.300L7 -23.500', '#fff6e6', 0.4) +
			line('M14.800 -27.500Q13.800 -25.500 11.800 -25.300', '#8d4a1c', 0.6)
		);
	};
	return {
		other,
		packed,
		fan,
		catSits
	};
})();
