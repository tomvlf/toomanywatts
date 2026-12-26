// SPDX-License-Identifier: Apache-2.0
/**
 * The ridden track in the record's label, drawn on its own small canvas once per second; the
 * record copies that canvas into the clipped hub. North up, the rider centered, 105 px per km.
 */

import type { LatLng } from '$lib/shared-kernel/value-objects';

/** Metres per degree of latitude; longitude scales with the cosine of the latitude. */
const M_PER_DEG = 111_320;
/** The rider's arrow looks back this far along the track for its direction. */
const ARROW_BACK_M = 60;

/** Where the label is drawn; the canvas context in the app, a recording fake in tests. */
export type LabelPen = Pick<
	CanvasRenderingContext2D,
	| 'fillStyle'
	| 'fillRect'
	| 'beginPath'
	| 'moveTo'
	| 'lineTo'
	| 'closePath'
	| 'stroke'
	| 'strokeStyle'
	| 'lineWidth'
	| 'lineJoin'
	| 'lineCap'
	| 'arc'
	| 'fill'
	| 'save'
	| 'restore'
	| 'translate'
	| 'rotate'
>;

/** Everything needed to draw the small map. */
export type TrackLabelOptions = Readonly<{
	/** The square canvas in device pixels. */
	size: number;
	/** Pixels per metre, already scaled by the device pixel ratio (0.105 at dpr 1). */
	pxPerM: number;
	/** The ridden path. */
	path: readonly LatLng[];
	/** Where the athlete is; null when unknown. */
	position: LatLng | null;
	/** The plain ground behind the track; the app has no terrain to draw. */
	land: string;
	/** The ridden track. */
	track: string;
	/** The edge around the track and the rider. */
	mark: string;
	/** The rider. */
	me: string;
}>;

/** The equirectangular distance between two positions, in metres. */
export function distanceM(a: LatLng, b: LatLng): number {
	const cos = Math.cos((a.lat * Math.PI) / 180);
	const dx = (b.lng - a.lng) * M_PER_DEG * cos;
	const dy = (b.lat - a.lat) * M_PER_DEG;
	return Math.hypot(dx, dy);
}

/** The point `metres` back along the track from the rider; null without that much track. */
export function backPoint(path: readonly LatLng[], from: LatLng, metres: number): LatLng | null {
	let acc = 0;
	let prev = from;
	for (let i = path.length - 1; i >= 0; i--) {
		const point = path[i]!;
		acc += distanceM(prev, point);
		if (acc >= metres) return point;
		prev = point;
	}
	return null;
}

/**
 * Draw the label map: plain land, the track north-up with a light edge and the rider centered,
 * and the rider as an arrow along the last 60 m of track, or a dot without one. The widths are
 * the prototype's, as shares of its 300 px map.
 */
export function drawTrackLabel(c: LabelPen, o: TrackLabelOptions): void {
	const half = o.size / 2;
	c.fillStyle = o.land;
	c.fillRect(0, 0, o.size, o.size);
	const center = o.position ?? o.path.at(-1) ?? null;
	if (!center) return;
	const cos = Math.cos((center.lat * Math.PI) / 180);
	/** From a place on earth to pixels around the rider. */
	const project = (p: LatLng) => ({
		x: half + (p.lng - center.lng) * M_PER_DEG * cos * o.pxPerM,
		y: half - (p.lat - center.lat) * M_PER_DEG * o.pxPerM
	});

	if (o.path.length > 1) {
		c.lineJoin = 'round';
		c.lineCap = 'round';
		c.beginPath();
		o.path.forEach((point, i) => {
			const q = project(point);
			if (i === 0) c.moveTo(q.x, q.y);
			else c.lineTo(q.x, q.y);
		});
		c.strokeStyle = o.mark;
		c.lineWidth = (o.size * 11) / 300;
		c.stroke();
		c.strokeStyle = o.track;
		c.lineWidth = (o.size * 6) / 300;
		c.stroke();
	}

	c.fillStyle = o.me;
	c.strokeStyle = o.mark;
	c.lineWidth = o.size / 60;
	const back = backPoint(o.path, center, ARROW_BACK_M);
	if (!back) {
		// Without 60 m of track there is no direction yet: a dot.
		c.beginPath();
		c.arc(half, half, o.size / 28, 0, 7);
		c.stroke();
		c.fill();
		return;
	}
	const from = project(back);
	const angle = Math.atan2(half - from.y, half - from.x);
	const r = o.size / 22;
	c.save();
	c.translate(half, half);
	c.rotate(angle);
	c.beginPath();
	c.moveTo(r * 1.25, 0);
	c.lineTo(-r * 0.9, r * 0.95);
	c.lineTo(-r * 0.4, 0);
	c.lineTo(-r * 0.9, -r * 0.95);
	c.closePath();
	c.stroke();
	c.fill();
	c.restore();
}
