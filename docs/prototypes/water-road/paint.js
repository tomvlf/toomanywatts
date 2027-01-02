// SPDX-License-Identifier: Apache-2.0
// Paints a drawing of the art kit (SVG text) on a canvas with plain canvas calls. The app's security
// rules forbid pictures from data: addresses, so this reads the few shapes that the kit uses itself.

/** The numbers of an attribute. */
const num = (el, name, other = 0) => parseFloat(el.getAttribute(name) ?? other);
/** Turns an SVG transform into canvas calls. */
const move = (ctx, text) => {
	for (const [, name, list] of (text ?? '').matchAll(/(\w+)\(([^)]*)\)/g)) {
		const v = list
			.trim()
			.split(/[\s,]+/)
			.map(Number);
		if (name === 'translate') ctx.translate(v[0], v[1] ?? 0);
		else if (name === 'scale') ctx.scale(v[0], v[1] ?? v[0]);
		else if (name === 'rotate') ctx.rotate((v[0] * Math.PI) / 180);
		else if (name === 'matrix') ctx.transform(...v);
	}
};
/** The outline of one shape, and the box around it when a gradient needs that. */
const outline = (el) => {
	const path = new Path2D();
	const name = el.nodeName;
	if (name === 'path') return [new Path2D(el.getAttribute('d')), null];
	if (name === 'rect') {
		const box = ['x', 'y', 'width', 'height'].map((a) => num(el, a));
		path.rect(...box);
		return [path, box];
	}
	if (name !== 'circle' && name !== 'ellipse') return [null, null];
	const [cx, cy] = [num(el, 'cx'), num(el, 'cy')];
	const [rx, ry] =
		name === 'circle' ? [num(el, 'r'), num(el, 'r')] : [num(el, 'rx'), num(el, 'ry')];
	path.ellipse(cx, cy, rx, ry, 0, 0, 2 * Math.PI);
	return [path, [cx - rx, cy - ry, rx * 2, ry * 2]];
};
/** A color, or the gradient that the drawing names. */
const ink = (ctx, root, value, box, color) => {
	if (value === 'currentColor') return color;
	const id = /^url\(#(.+)\)$/.exec(value)?.[1];
	if (!id) return value;
	const el = root.querySelector(`[id="${id}"]`);
	const [x, y, w, h] = box;
	const made =
		el.nodeName === 'linearGradient'
			? ctx.createLinearGradient(x, y + h * num(el, 'y1'), x, y + h * num(el, 'y2', 1))
			: ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w / 2);
	for (const stop of el.children) {
		const clear = Math.round(num(stop, 'stop-opacity', 1) * 255);
		const at = stop.getAttribute('offset');
		made.addColorStop(
			at.endsWith('%') ? parseFloat(at) / 100 : Number(at),
			stop.getAttribute('stop-color') + (clear + 256).toString(16).slice(1)
		);
	}
	return made;
};
/** Paints one element with everything in it. */
const paint = (ctx, root, el, color) => {
	if (/^(defs|clipPath|linearGradient|radialGradient)$/.test(el.nodeName)) return;
	ctx.save();
	move(ctx, el.getAttribute('transform'));
	ctx.globalAlpha *= num(el, 'opacity', 1);
	const clip = /#(.+)\)/.exec(el.getAttribute('clip-path') ?? '')?.[1];
	if (clip) ctx.clip(outline(root.querySelector(`[id="${clip}"] > *`))[0]);
	const [path, box] = outline(el);
	if (!path) for (const child of el.children) paint(ctx, root, child, color);
	else {
		const fill = el.getAttribute('fill') ?? '#000';
		if (fill !== 'none') {
			ctx.fillStyle = ink(ctx, root, fill, box, color);
			ctx.fill(path);
		}
		const stroke = el.getAttribute('stroke');
		if (stroke && stroke !== 'none') {
			ctx.strokeStyle = ink(ctx, root, stroke, box, color);
			ctx.lineWidth = num(el, 'stroke-width', 1);
			ctx.lineCap = el.getAttribute('stroke-linecap') ?? 'butt';
			ctx.lineJoin = el.getAttribute('stroke-linejoin') ?? 'miter';
			ctx.setLineDash(
				(el.getAttribute('stroke-dasharray') ?? '')
					.split(/[\s,]+/)
					.filter(Boolean)
					.map(Number)
			);
			ctx.stroke(path);
		}
	}
	ctx.restore();
};
/** Paints a drawing on a canvas where it stands now. */
export const paintArt = (ctx, art, color = '#2c6a73') => {
	const doc = new DOMParser().parseFromString(
		`<svg>${art}</svg>`,
		// The kit sometimes names an attribute twice, which only the HTML reader accepts.
		'text/html'
	);
	const root = doc.querySelector('svg');
	for (const child of root.children) paint(ctx, root, child, color);
};
/**
 * A drawing made once in three sizes and after that only copied. `box` is [x, y, width, height] in its
 * own units; `most` is the largest number of screen pixels per unit it is shown with.
 */
export const sprite = (art, box, most, color) => {
	const [x, y, w, h] = box;
	const sizes = [1, 0.5, 0.25].map((share) => {
		const k = most * share;
		const canvas = document.createElement('canvas');
		canvas.width = Math.max(1, Math.ceil(w * k));
		canvas.height = Math.max(1, Math.ceil(h * k));
		const ctx = canvas.getContext('2d');
		ctx.scale(k, k);
		ctx.translate(-x, -y);
		paintArt(ctx, art, color);
		return { k, canvas };
	});
	/** Copies it with its [0, 0] where the canvas stands; `scale` is screen pixels per unit. */
	return (ctx, scale) => {
		const fit = sizes.findLast((size) => size.k >= scale * 0.98) ?? sizes[0];
		ctx.drawImage(fit.canvas, x, y, fit.canvas.width / fit.k, fit.canvas.height / fit.k);
	};
};
