// SPDX-License-Identifier: Apache-2.0
// The people seen from the side. Every picture was made from a body in 3D by ../figures-3d/bake.mjs:
// one sharp picture for when they stand still, and for the sports twelve pictures of one turn.

const RIDER = { box: [-44, -198, 190, 212], middle: 49, head: [30, 155] };
/** The box of each picture in cm, the middle that stands on your place, and where the head is. */
export const SIDES = {
	steady: { ...RIDER, head: [23, 148] },
	easy: { ...RIDER, head: [14, 155] },
	climb: { ...RIDER, head: [34, 163] },
	wait: { ...RIDER, head: [19, 160] },
	bike: RIDER,
	won: { box: [-44, -224, 190, 238], middle: 49, head: [-26, 150] },
	run: { box: [-92, -196, 184, 210], middle: 0, head: [6, 160] },
	ran: { box: [-92, -222, 184, 236], middle: 0, head: [6, 160] },
	swim: { box: [-166, -52, 262, 116], middle: 0, head: [30, 5] },
	row: { box: [-262, -136, 524, 186], middle: 0, head: [-8, 98] },
	rest: { box: [-180, -186, 360, 200], middle: 0, head: [-52, 100] }
};
const MOVING = ['steady', 'easy', 'climb', 'run', 'swim', 'row'];
/** How many pictures are in the page for one person. */
export const NAMES = Object.keys(SIDES).flatMap((name) =>
	MOVING.includes(name) ? [name, `${name}-moves`] : [name]
);
const [FRAMES, COLUMNS] = [12, 4];

const decode = async (url) => {
	const image = new Image();
	image.src = url;
	await image.decode();
	return image;
};
/** The pictures of both people; `picture` gives the address of one of them. */
export const loadPeople = (picture) => {
	const sheets = new Map();
	const colored = new Map();
	/** A picture with a color over it, for you last year or in the dark. */
	const tinted = (key, image, [color, share]) => {
		const name = `${key}/${color}/${share}`;
		if (!colored.has(name)) {
			const canvas = document.createElement('canvas');
			[canvas.width, canvas.height] = [image.width, image.height];
			const ctx = canvas.getContext('2d');
			ctx.drawImage(image, 0, 0);
			ctx.globalCompositeOperation = 'source-atop';
			ctx.globalAlpha = share;
			ctx.fillStyle = color;
			ctx.fillRect(0, 0, canvas.width, canvas.height);
			colored.set(name, canvas);
		}
		return colored.get(name);
	};
	return {
		async load(who) {
			await Promise.all(
				NAMES.map(async (name) => {
					const key = `side-${name.replace('-moves', '')}-${who}${name.endsWith('-moves') ? '-moves' : ''}`;
					if (!sheets.has(key)) sheets.set(key, await decode(picture(key)));
				})
			);
		},
		/**
		 * Draws someone in cm, with their middle on [0, 0] on the road. Without `phase` they stand still;
		 * with it they are at that part of their turn.
		 */
		draw(ctx, name, who, { phase = null, tint = null } = {}) {
			const { box, middle } = SIDES[name];
			const moves = phase !== null && MOVING.includes(name);
			const key = `side-${name}-${who}${moves ? '-moves' : ''}`;
			const image = tint ? tinted(key, sheets.get(key), tint) : sheets.get(key);
			const place = [box[0] - middle, box[1], box[2], box[3]];
			ctx.imageSmoothingQuality = 'high';
			if (!moves) return ctx.drawImage(image, ...place);
			const i = Math.floor((((phase % 1) + 1) % 1) * FRAMES);
			const [w, h] = [image.width / COLUMNS, image.height / (FRAMES / COLUMNS)];
			ctx.drawImage(image, (i % COLUMNS) * w, Math.floor(i / COLUMNS) * h, w, h, ...place);
		}
	};
};
/** What you look like at work in each sport: sitting for an easy day, out of the saddle for a hard one. */
export const pose = (sport, kind) => {
	if (sport !== 'ride') return sport;
	return { hard: 'climb', allout: 'climb', easy: 'easy' }[kind] ?? 'steady';
};
