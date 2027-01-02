// SPDX-License-Identifier: Apache-2.0
// From a workout and the size of a page to the view that the places are painted for, and the painting
// of a whole scene with the person in it.
import { PLACES } from './places.js';
import { clamp, dot, fade, glass, glow, range, dice } from './scenery.js';
import { foam } from './waters.js';

/** The place for a sport and a kind of day. */
export const placeOf = (sport, kind) => {
	if (kind === 'rest' || kind === 'new' || kind === 'goal') return kind;
	if (sport === 'ride') return kind;
	if (sport === 'run') return 'run';
	return sport + ({ medium: 'medium', long: 'medium', hard: 'hard', allout: 'hard' }[kind] ?? '');
};
/** One mountain for every hard part of a workout: steps are [minutes, effort]. */
export const peaksOf = (steps, [from, to] = [0.06, 0.94]) => {
	const all = steps.reduce((sum, [minutes]) => sum + minutes, 0);
	let now = 0;
	return steps.flatMap(([minutes, effort]) => {
		const middle = now + minutes / 2;
		now += minutes;
		if (effort < 0.58) return [];
		return [
			{
				x: from + ((to - from) * middle) / all,
				half: ((minutes / all) * (to - from)) / 2,
				h: clamp((effort - 0.45) / 0.47, 0.2, 1),
				label: `${minutes} min`
			}
		];
	});
};
/** The sharpness of the canvases: no more than twice, or a phone runs out of memory. */
export const sharp = () => Math.min(2, Math.max(1, window.devicePixelRatio || 1));
export const fit = (canvas, w, h, q) => {
	const [W, H] = [Math.round(w * q), Math.round(h * q)];
	if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H];
	const ctx = canvas.getContext('2d');
	ctx.setTransform(q, 0, 0, q, 0, 0);
	return ctx;
};
/** Turns day into night: every layer goes dark blue, and the sky gets stars and a moon. */
export const darken = (scene, v) => {
	scene.list.forEach(({ canvas }, i) => {
		const ctx = canvas.getContext('2d');
		ctx.save();
		if (i === 0) {
			const g = { ctx };
			ctx.fillStyle = fade(g, 0, v.hz, ['#0a1236', '#18265c', '#33457f']);
			ctx.fillRect(-4, -4, v.w + 8, v.h + 8);
			const roll = dice(12);
			range(Math.round((v.w * v.hz) / 1500), () => {
				ctx.fillStyle = glass('#fff8e0', 0.3 + roll() * 0.7);
				dot(ctx, roll() * v.w, roll() ** 1.3 * v.hz, 0.5 + roll() * 1.1);
			});
			const [x, y, r] = [v.w * 0.8, v.sky + 34, 22];
			glow(g, x, y, r * 6, [
				[0, glass('#fff3cf', 0.45)],
				[0.3, glass('#fff3cf', 0.14)],
				[1, glass('#fff3cf', 0)]
			]);
			ctx.fillStyle = '#fff6d9';
			dot(ctx, x, y, r);
			ctx.fillStyle = glass('#e3d3a4', 0.6);
			for (const [dx, dy, s] of [
				[-7, -5, 4],
				[5, 4, 5],
				[-3, 9, 3],
				[8, -8, 2.4]
			])
				dot(ctx, x + dx, y + dy, s, s * 0.9);
		} else {
			ctx.globalCompositeOperation = 'source-atop';
			ctx.fillStyle = glass(i === 1 ? '#25356f' : '#0e1a48', 0.74);
			ctx.fillRect(-4, -4, v.w + 8, v.h + 8);
		}
		ctx.restore();
	});
	return { ...scene, ink: '#ffffff', floor: '#0a1a33', night: true };
};
/** Paints a place, without people. */
export const paintPlace = (name, v) => ({ v, name, ...PLACES[name](v) });

/** Your place on the road: the canvas in cm with [0, 0] under you, turned along the slope. */
export const onRoad = (ctx, v, x, k, paint) => {
	ctx.save();
	ctx.translate(x, v.y(x));
	ctx.rotate(Math.atan((v.y(x + 8) - v.y(x - 8)) / 16));
	ctx.scale(k, k);
	paint();
	ctx.restore();
};
/** Draws the person, and for a boat also the mirror image in the water. */
export const person = (
	ctx,
	people,
	scene,
	{ name, who, x = scene.v.cx, k = scene.v.k, phase = null, tint = null }
) => {
	const look = { phase, tint: tint ?? (scene.night ? ['#0e1a48', 0.4] : null) };
	onRoad(ctx, scene.v, x, k, () => {
		if (name === 'row') {
			ctx.save();
			ctx.scale(1, -1);
			ctx.globalAlpha *= 0.28;
			people.draw(ctx, name, who, look);
			ctx.restore();
		}
		people.draw(ctx, name, who, look);
	});
};
/** The white water around a swimmer, over the surface. */
export const splash = (ctx, scene, { name, x = scene.v.cx, k = scene.v.k, phase = 0 }) => {
	if (name === 'swim') foam(ctx, x, scene.v.y(x), k, phase ?? 0);
};
const minis = new Map();
/** A small picture of a place. It is painted once and kept. */
export const mini = (place, steps, [w, h] = [260, 300]) => {
	const key = `${place}/${w}/${h}/${steps.length}`;
	if (!minis.has(key)) {
		const rest = place === 'rest';
		const k = rest ? 0.62 : 0.9;
		const base = h - (place.startsWith('swim') ? 90 : 40);
		const slope = { hard: 0.12, allout: 0.3 }[place] ?? 0;
		const v = {
			w,
			h,
			q: 0.7,
			k,
			base,
			cx: w / 2,
			y: (x) => base - (x - w / 2) * slope,
			hz: base - (place.startsWith('swim') ? 30 : 77 * k),
			sky: 16,
			peaks: peaksOf(steps)
		};
		const scene = paintPlace(place, v);
		const canvas = document.createElement('canvas');
		const ctx = fit(canvas, w, h, v.q);
		for (const { canvas: sheet } of scene.list) ctx.drawImage(sheet, 0, 0, w, h);
		minis.set(key, { canvas, floor: scene.floor });
	}
	return minis.get(key);
};
