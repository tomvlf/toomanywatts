// SPDX-License-Identifier: Apache-2.0
// Paints a drawing of this folder (SVG text) on a canvas with plain canvas calls, so a worker can do it
// while the page stays free. The app's security rules forbid pictures from text addresses, and a worker
// cannot read SVG, so this reads the few shapes that the drawings use itself.

/** One part of a drawing: its name, what is written on it and the parts inside it. */
const TAG = /<(\/?)([a-zA-Z]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g;
/** Reads a drawing as a tree of parts; `ids` finds the clips and gradients by name. */
const read = (text) => {
	const root = { name: 'svg', has: {}, parts: [] };
	const ids = new Map();
	const open = [root];
	for (const [, end, name, words, whole] of text.matchAll(TAG)) {
		if (end) {
			open.pop();
			continue;
		}
		// The drawings sometimes name a thing twice; the first one counts, as in a browser.
		const pairs = [...words.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]);
		const has = Object.fromEntries(pairs.reverse());
		const el = { name, has, parts: [] };
		if (has.id) ids.set(has.id, el);
		open.at(-1).parts.push(el);
		if (!whole) open.push(el);
	}
	return { root, ids };
};
/** A number that is written on a part. */
const num = (el, name, other = 0) => parseFloat(el.has[name] ?? other);
/** Turns an SVG transform into canvas calls. */
const move = (ctx, text = '') => {
	for (const [, name, list] of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
		const v = list
			.trim()
			.split(/[\s,]+/)
			.map(Number);
		if (name === 'translate') ctx.translate(v[0], v[1] ?? 0);
		else if (name === 'scale') ctx.scale(v[0], v[1] ?? v[0]);
		else if (name === 'rotate') {
			ctx.translate(v[1] ?? 0, v[2] ?? 0);
			ctx.rotate((v[0] * Math.PI) / 180);
			ctx.translate(-(v[1] ?? 0), -(v[2] ?? 0));
		} else if (name === 'matrix') ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
	}
};
/** The outline of one shape, and the box around it when a gradient needs that. */
const outline = (el) => {
	const path = new Path2D();
	const { name } = el;
	if (name === 'path') return [new Path2D(el.has.d), null];
	if (name === 'rect') {
		const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((a) => num(el, a));
		const r = Math.min(num(el, 'rx', num(el, 'ry')), w / 2, h / 2);
		if (r > 0) path.roundRect(x, y, w, h, r);
		else path.rect(x, y, w, h);
		return [path, [x, y, w, h]];
	}
	if (name !== 'circle' && name !== 'ellipse') return [null, null];
	const [cx, cy] = [num(el, 'cx'), num(el, 'cy')];
	const [rx, ry] =
		name === 'circle' ? [num(el, 'r'), num(el, 'r')] : [num(el, 'rx'), num(el, 'ry')];
	path.ellipse(cx, cy, rx, ry, 0, 0, 2 * Math.PI);
	return [path, [cx - rx, cy - ry, rx * 2, ry * 2]];
};
/** A color, or the gradient that the drawing names. */
const ink = (ctx, ids, value, box, color) => {
	if (value === 'currentColor') return color;
	const id = /^url\(#(.+)\)$/.exec(value)?.[1];
	if (!id) return value;
	const el = ids.get(id);
	const [x, y, w, h] = box ?? [0, 0, 1, 1];
	const made =
		el.name === 'linearGradient'
			? ctx.createLinearGradient(x, y + h * num(el, 'y1'), x, y + h * num(el, 'y2', 1))
			: ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w / 2);
	for (const stop of el.parts) {
		const clear = Math.round(num(stop, 'stop-opacity', 1) * 255);
		const at = stop.has.offset;
		made.addColorStop(
			at.endsWith('%') ? parseFloat(at) / 100 : Number(at),
			stop.has['stop-color'] + (clear + 256).toString(16).slice(1)
		);
	}
	return made;
};
/** Paints one part with everything in it. */
const paint = (ctx, ids, el, color) => {
	if (/^(defs|clipPath|linearGradient|radialGradient)$/.test(el.name)) return;
	ctx.save();
	move(ctx, el.has.transform);
	ctx.globalAlpha *= num(el, 'opacity', 1);
	const clip = /#(.+)\)/.exec(el.has['clip-path'] ?? '')?.[1];
	if (clip) ctx.clip(outline(ids.get(clip).parts[0])[0]);
	const [path, box] = outline(el);
	if (!path) for (const part of el.parts) paint(ctx, ids, part, color);
	else {
		const fill = el.has.fill ?? '#000';
		if (fill !== 'none') {
			ctx.fillStyle = ink(ctx, ids, fill, box, color);
			ctx.fill(path);
		}
		const { stroke } = el.has;
		if (stroke && stroke !== 'none') {
			ctx.strokeStyle = ink(ctx, ids, stroke, box, color);
			ctx.lineWidth = num(el, 'stroke-width', 1);
			ctx.lineCap = el.has['stroke-linecap'] ?? 'butt';
			ctx.lineJoin = el.has['stroke-linejoin'] ?? 'miter';
			ctx.setLineDash(
				(el.has['stroke-dasharray'] ?? '')
					.split(/[\s,]+/)
					.filter(Boolean)
					.map(Number)
			);
			ctx.stroke(path);
		}
	}
	ctx.restore();
};
/** Paints a drawing on a canvas where it stands now; `color` is what the drawing calls currentColor. */
const art = (ctx, text, color = '#2c6a73') => {
	const { root, ids } = read(text);
	for (const el of root.parts) paint(ctx, ids, el, color);
};

/**
 * The drawings of one scene that are painted once and after that only copied. `add` and `sheet` write
 * down what to paint and give a function that copies it; that works as soon as `fill` has brought the
 * pictures. The list `jobs` is plain data, so it can go to a worker.
 */
const press = () => {
	const jobs = [];
	let pictures = [];
	return {
		jobs,
		/** The painted pictures have arrived, in the order of `jobs`. */
		fill: (done) => {
			pictures = done;
		},
		/**
		 * A drawing in three sizes. `box` is [x, y, width, height] in its own units; `most` is the
		 * largest number of screen pixels per unit it is shown with. The copy stands with its [0, 0]
		 * where the canvas is; `scale` is screen pixels per unit.
		 */
		add: (text, box, most, color) => {
			const scales = [1, 0.5, 0.25].map((share) => most * share);
			const at = jobs.push({ text, box, scales, color }) - 1;
			return (ctx, scale) => {
				const fit = Math.max(
					0,
					scales.findLastIndex((size) => size >= scale * 0.98)
				);
				const { box: part, sizes } = pictures[at];
				const k = scales[fit];
				const picture = sizes[fit];
				ctx.drawImage(picture, part[0], part[1], picture.width / k, picture.height / k);
			};
		},
		/**
		 * A drawing in one size that fills a part of the page, such as the sky. The copy takes the strip
		 * from `from` to `to`, in units of the drawing, and lays it `dx` and `dy` aside. Set `solid` for
		 * a drawing that covers its whole box: that copies faster.
		 */
		sheet: (text, box, scale, solid = false) => {
			const at = jobs.push({ text, box, scales: [scale], solid }) - 1;
			const [x, y, , h] = box;
			return (ctx, dx = 0, dy = 0, from = y, to = y + h) => {
				const picture = pictures[at].sizes[0];
				// Whole pixels of the picture, so that nothing has to be blended.
				const top = Math.max(0, Math.floor((from - y) * scale));
				const long = Math.min(picture.height, Math.ceil((to - y) * scale)) - top;
				if (long <= 0) return;
				ctx.drawImage(
					picture,
					0,
					top,
					picture.width,
					long,
					x + dx,
					y + dy + top / scale,
					picture.width / scale,
					long / scale
				);
			};
		}
	};
};

/** Reading, painting and listing the drawings that go on a canvas. */
export const PAINT = { read, art, press };
