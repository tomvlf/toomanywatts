// SPDX-License-Identifier: Apache-2.0
// The picture of Home, without the page around it: what today is and how large the page is go in,
// drawings and the places of the words come out. The page itself is in rider.js.
// Copied from docs/prototypes/home/picture.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
export const HOME = (() => {
	const { n } = D;
	/** How the rider sits on each kind of day. */
	const POSE = { hard: 'climb', medium: 'steady', easy: 'easy', long: 'steady', goal: 'wait' };
	/** Who is in the picture: the drawing, where the balloon points to, and on which side it stands. */
	const cast = (look, pose) => {
		const { kind, who, water, lamp, dark, done } = look;
		if (look.absent) return { art: F.alone(who, { water }), mouth: null };
		if (kind === 'rest') return { art: F.lounger(who), mouth: [6, -70], where: 'above' };
		if (kind === 'new')
			return {
				art:
					F.alone(who, { water: 1 }) +
					F.helmet([98, -66], 26, F.WHO[who]) +
					F.rideShoe([137, 15], 2, F.WHO[who], true) +
					F.rideShoe([146, 18], -5, F.WHO[who], false),
				mouth: [0, 0],
				where: ''
			};
		if (kind === 'run')
			return {
				art: F.runShadow() + F.runner(who, { up: done, night: dark }),
				mouth: done ? [72, -118] : [34, -124],
				where: done ? 'after' : ''
			};
		const { skull } = F.joints(pose);
		return {
			art:
				F.shadow(pose) +
				(lamp ? P.beams() : '') +
				F.rider(pose, who, { water, number: kind === 'goal', lamp, night: dark }),
			mouth: [skull[0] + (done ? 19 : -18), skull[1] - 2],
			where: done ? 'after' : ''
		};
	};
	/** What happened, on top of the place: flags and cheers after the ride, a barrier when it waits. */
	const extras = (look, v, place) => {
		if (look.done && place.stage)
			return {
				land:
					P.flags(place.stage) +
					(look.kind === 'hard'
						? P.crowd(v, -6, place.fans, 5) + P.crowd(v, 5, place.fans, 23)
						: ''),
				near: P.confetti(v, ['#fbb13c', '#f0533f', '#ffffff', '#1d8388'])
			};
		if (look.held)
			return {
				land:
					P.cloud(v.x0 + 52, v.clear + 34, 1.5, '#b3a7b6') +
					P.cloud(v.x0 + 4, v.clear + 46, 1.7, '#8d8398') +
					P.cloud(v.x1 - 86, v.clear + 48, 1.9, '#8d8398'),
				near: `<g transform="translate(155 ${n(P.on(v, 155, 32))}) rotate(-7) scale(.92)">${P.barrier()}</g>`
			};
		return { land: '', near: '' };
	};
	/**
	 * The whole picture. `look` is what today is:
	 * - kind: hard, medium, easy, long, run, rest, goal or new (nothing known yet);
	 * - steps: the workout as pairs of minutes and share of FTP;
	 * - written: whether the hills carry their minutes;
	 * - done, held, absent: ridden, held back by the coach, or a past day without a ride;
	 * - lamp, dark: the lights are on, and it is night;
	 * - who, water: man or woman, and how full the bottle is, from 0 to 1.
	 * `size` is the page in pixels: w and h of the picture, `card` where the card over it starts, `words`
	 * where the words above end, `wide` for a computer, `sign` whether there is a goal, and `balloon`
	 * the width of the balloon.
	 */
	const picture = (look, size) => {
		const { w, h, wide } = size;
		const small = h < 620 && !wide;
		const low = wide ? h * 0.86 : size.card - (small ? 24 : 38);
		const top = size.words;
		const label = look.written ? (small ? 24 : wide ? 56 : 42) : 8;
		// The rider is as large as the room between the words and the card allows.
		const k = P.clamp(
			Math.min(
				(w - (wide ? 230 : 92)) / 166,
				(low - top - label - (small ? 12 : 26)) /
					(look.done ? 204 : look.kind === 'goal' ? 216 : 182)
			),
			0.4,
			4.4
		);
		// On a short screen the rider is small and stands further in, so that the balloon fits behind.
		const left = (w - 166 * k) * (wide || w - 166 * k > 130 ? 0.42 : 0.2);
		const slope = look.kind === 'hard' ? 7 : 0;
		const v = {
			x0: -33.5 - left / k,
			x1: -33.5 + (w - left) / k,
			y0: 34 - low / k,
			y1: 34 + (h - low) / k,
			clear: 34 - (low - top) / k,
			foot: -30,
			peak: 34 - (low - top - label - 8 - (look.done ? 24 * k : 0)) / k,
			steps: look.steps,
			who: look.who,
			water: look.water,
			dark: look.dark,
			rise: (x) => -(x - 49.5) * Math.tan((slope * Math.PI) / 180)
		};
		/** From the centimetres of the drawing to the pixels of the page. */
		const px = (x, y) => [left + (x + 33.5) * k, low + (y - 34) * k];
		const place = P.SCENES[look.kind](v);
		const pose = look.done ? 'won' : look.held ? 'wait' : POSE[look.kind];
		const { art, mouth, where } = cast(look, pose);
		const more = extras(look, v, place);
		const move = `translate(${n(left + 33.5 * k)} ${n(low - 34 * k)}) scale(${Math.round(k * 1000) / 1000})`;
		const tilt = slope ? `rotate(${-slope} 49.500 34)` : '';
		// The road sign: right of the front wheel, or behind the saddle when the road is closed.
		let [sign, pole] = [null, ''];
		if (size.sign) {
			const across = Math.max(small ? 54 : 64, 35 * k);
			const X = look.held
				? -33.5 + (across / 2 + 6 - left) / k
				: Math.min(156, v.x1 - (across / 2 + 6) / k);
			const foot = 26 + v.rise(X);
			const board = look.kind === 'rest' ? -16 : look.held ? foot - 78 : foot - 32;
			const [x, y] = px(X, board);
			sign = { x, y, size: across };
			if (look.kind !== 'rest')
				pole =
					D.line(`M${n(X)} ${n(foot)}V${n(board - 4)}`, '#e6edeb', 3.4) +
					D.line(`M${n(X + 1)} ${n(foot)}V${n(board - 4)}`, '#a5b5b1', 1.3);
		}
		// The balloon stands behind the head.
		let says = null;
		if (mouth) {
			const p = D.turn([mouth[0] - 49.5, mouth[1] - 34], -slope);
			const [x, y] = px(p[0] + 49.5, p[1] + 34);
			const room = size.balloon;
			says = {
				where,
				x:
					where === 'after'
						? Math.min(x + 8, w - room - 10)
						: where === 'above'
							? Math.max(x, room * 0.3 + 10)
							: Math.max(x - 10, room + 10),
				y: where === 'above' ? y - 12 : where === 'after' ? y + Math.max(26, 12 * k) : y
			};
		}
		return {
			/** The color of the words on this picture. */
			ink: look.dark ? '#ffffff' : place.ink,
			/** A hammock and a parked bike belong to their place; a rider goes along to the next day. */
			stays: Boolean(look.absent) || look.kind === 'rest' || look.kind === 'new',
			land: `<g transform="${move}">${place.back}${place.stage ? P.crest(place.stage, place.crest) : ''}${place.over ?? ''}${more.land}${place.road ? P.road(v, place.road) : ''}${look.dark ? P.night(v, place) + (place.stage ? P.crest(place.stage, '#fff3cf') : '') : ''}${pole}</g>`,
			rider: `<g transform="${move}"><g transform="${tilt}">${art}</g>${more.near}</g>`,
			front: `<g transform="${move}"${look.dark ? ' opacity=".45"' : ''}>${place.front(52)}</g>`,
			/** The tops of the workout, for the minutes above them. */
			tops:
				place.stage && look.written
					? place.stage.tops.map((t) => {
							const [x, y] = px(t.x, t.y);
							return { x, y: y - 7, min: t.min };
						})
					: [],
			sign,
			says
		};
	};
	/** The colors of a day in the week: sky, hills and land. */
	const TILE = {
		hard: ['#ffd98a', '#ee7a3f', '#4b1f36'],
		medium: ['#d8ec9f', '#4f9a52', '#1e4a34'],
		easy: ['#a9def4', '#6fbf73', '#236b55'],
		long: ['#ffd3ae', '#6f6bc9', '#2c2a6b'],
		run: ['#ffd3df', '#d9688c', '#7a2c50'],
		rest: ['#cfc6f7', '#a99be9', '#5b49b4']
	};
	/** One day of the week as a landscape of w by h pixels: its workout as hills, a moon or a flag. */
	const tile = (kind, steps, w, h) => {
		const mid = `<g transform="translate(${n(w / 2 - 24)} 0)">`;
		if (kind === 'goal')
			return `<rect width="${w}" height="${h}" fill="#a5dcf3"/>${mid}<path d="M18 ${h}V9" stroke="#10333f" stroke-width="2.400" stroke-linecap="round"/><path d="M18 9h16v11H18z" fill="#fff"/><path d="M18 9h4v3.700h-4zM26 9h4v3.700h-4zM22 12.700h4v3.600h-4zM30 12.700h4v3.600h-4zM18 16.300h4V20h-4zM26 16.300h4V20h-4z" fill="#10333f"/></g><rect y="${h - 5}" width="${w}" height="5" fill="#5f6d74"/>`;
		const [sky, hill, land] = TILE[kind];
		const s = steps && P.stage({ x0: 0, x1: w, foot: h - 5, peak: 7 }, steps, { rough: 0 });
		const hills = s
			? D.fill(s.shape, hill) + D.line(s.crest, '#fff', 1.6, 'opacity=".85"')
			: `${mid}${D.fill('M27 7.500A7 7 0 1 0 33.500 17A8.400 8.400 0 0 1 27 7.500z', '#fff')}</g>`;
		return `<rect width="${w}" height="${h}" fill="${sky}"/>${hills}<rect y="${h - 5}" width="${w}" height="5" fill="${land}"/>`;
	};
	/** The bottle in the balloon with the form, standing on [0, 0]; 12 wide and 25 high. */
	const bottle = (who, water) => F.bottle([0, 0], 0, water, F.WHO[who]);
	return { picture, tile, bottle };
})();
