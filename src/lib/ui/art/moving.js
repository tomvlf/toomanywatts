// SPDX-License-Identifier: Apache-2.0
// The one who moves on the Coach road: the frames of one stroke or one stride, seen from behind. They
// are pictures of a body in 3D, made by docs/prototypes/figures-3d.

/**
 * For each figure: how many frames there are and how they lie in the file, the box of a frame in cm with
 * [0, 0] where you are, and how many strokes go in one week of the road. The foam in the frames moves as
 * far as the water does in that time.
 */
const FIGURES = {
	swimmer: { frames: 32, columns: 8, box: [-76, -58, 152, 156], strokes: 1.5 },
	rower: { frames: 28, columns: 4, box: [-268, -142, 536, 286], strokes: 1.25 },
	cyclist: { frames: 24, columns: 8, box: [-46, -188, 92, 200], strokes: 2 },
	runner: { frames: 24, columns: 8, box: [-46, -186, 92, 208], strokes: 2 }
};
/**
 * Copies the frame of a moment. `sheets` are the same file in smaller and smaller sizes, `phase` counts
 * strokes, and `scale` is screen pixels per cm.
 */
const frame = (ctx, figure, sheets, phase, scale) => {
	const { frames, columns, box } = FIGURES[figure];
	const i = Math.floor((((phase % 1) + 1) % 1) * frames);
	const rows = frames / columns;
	// A frame that is stretched a few percent still looks sharp.
	const sheet =
		sheets.findLast((picture) => picture.width / columns >= scale * box[2] * 0.94) ?? sheets[0];
	const [w, h] = [sheet.width / columns, sheet.height / rows];
	ctx.drawImage(
		sheet,
		(i % columns) * w,
		Math.floor(i / columns) * h,
		w,
		h,
		box[0],
		box[1],
		box[2],
		box[3]
	);
};

/** The figures that move, and the copying of one of their frames. */
export const MOVING = { FIGURES, frame };
