// SPDX-License-Identifier: Apache-2.0
// The one who moves: the frames of one stroke or one stride, drawn from a body in 3D by bake.mjs.

/**
 * For each figure: how many frames there are and how they lie in the picture, the box of a frame in cm
 * with [0, 0] where you are, and how many strokes go in one week of the road. The foam in the frames
 * moves as far as the water does in that time.
 */
export const FIGURES = {
	swimmer: { frames: 32, columns: 8, box: [-76, -58, 152, 156], strokes: 1.5 },
	rower: { frames: 28, columns: 4, box: [-268, -142, 536, 286], strokes: 1.25 },
	cyclist: { frames: 24, columns: 8, box: [-46, -188, 92, 200], strokes: 2 },
	runner: { frames: 24, columns: 8, box: [-46, -186, 92, 208], strokes: 2 }
};

/** Reads the frames of a figure, also at half size for the ones further away. */
export const loadFrames = async (figure, url) => {
	const { frames: FRAMES, columns: COLUMNS, box: BOX } = FIGURES[figure];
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
