// SPDX-License-Identifier: Apache-2.0
// The swimmer: 32 frames of one front crawl, drawn from a body in 3D by body/bake.mjs.

/** How the frames lie in the picture, and the box of each in cm with [0, 0] between the shoulders. */
const [FRAMES, COLUMNS] = [32, 8];
const BOX = [-76, -58, 152, 156];
/** How many strokes fit in one week of the road; the foam in the frames moves as far as the water. */
export const STROKES = 1.5;

/** Reads the frames, also at half size for swimmers further away. */
export const loadSwimmer = async (url) => {
	const picture = new Image();
	picture.src = url;
	await picture.decode();
	const sheets = [1, 0.5, 0.25].map((share) => {
		const canvas = document.createElement('canvas');
		canvas.width = Math.round(picture.width * share);
		canvas.height = Math.round(picture.height * share);
		const c = canvas.getContext('2d');
		c.imageSmoothingQuality = 'high';
		c.drawImage(picture, 0, 0, canvas.width, canvas.height);
		return canvas;
	});
	const [w, h] = [picture.width / COLUMNS, picture.height / (FRAMES / COLUMNS)];
	/** Draws the moment `phase` of the stroke; `scale` is screen pixels per cm. */
	return (ctx, phase, scale) => {
		const i = Math.floor((((phase % 1) + 1) % 1) * FRAMES);
		const need = (scale * BOX[2]) / w;
		const step = need > 0.5 ? 0 : need > 0.25 ? 1 : 2;
		const k = [1, 0.5, 0.25][step];
		ctx.drawImage(
			sheets[step],
			(i % COLUMNS) * w * k,
			Math.floor(i / COLUMNS) * h * k,
			w * k,
			h * k,
			...BOX
		);
	};
};
