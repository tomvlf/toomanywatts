// SPDX-License-Identifier: Apache-2.0
/** @file Reads the pictures of you from the side, and keeps the last ones a page asked for. */
import { figureUrl, type Person } from './figure-files';
import { readPicture } from './painter';
import { SIDES, type SidePose } from './sides.js';

/** How many pictures a page keeps: you standing still and in motion, for three poses. */
const KEPT = 6;

/** Opens a shelf for one page. The pictures go away with the page that asked for them. */
export function sidePictures() {
	const read = new Map<string, Promise<ImageBitmap | null>>();
	/** One file, or null when it cannot be read: the land is there without it too. */
	function open(name: string): Promise<ImageBitmap | null> {
		const known = read.get(name);
		if (known) return known;
		const made = readPicture(figureUrl(name)).then(
			([picture]) => picture!,
			() => {
				read.delete(name);
				return null;
			}
		);
		read.set(name, made);
		const [oldest] = read.keys();
		if (read.size > KEPT && oldest !== undefined) read.delete(oldest);
		return made;
	}
	return {
		/** You standing still. */
		still: (pose: SidePose, who: Person) => open(`side-${pose}-${who}`),
		/** The sheet with one whole turn; null for a pose that only stands still. */
		moves: (pose: SidePose, who: Person) =>
			SIDES.POSES[pose].moves ? open(`side-${pose}-moves-${who}`) : Promise.resolve(null)
	};
}
