// SPDX-License-Identifier: Apache-2.0
/**
 * @file Keeps the last landscapes that a page asked the worker for, so the way back to one is at once.
 * Older ones give their memory back, except the one that is on the canvas.
 */

/** Opens a shelf for `most` landscapes of one page. */
export function keptLands(most: number) {
	const lands = new Map<string, Promise<ImageBitmap[]>>();
	/** The landscape on the canvas. */
	let showing = '';
	/** Gives the memory of a landscape back. */
	function drop(name: string) {
		const land = lands.get(name);
		lands.delete(name);
		land?.then(
			(layers) => layers.forEach((layer) => layer.close()),
			() => undefined
		);
	}
	return {
		/** A landscape by its name; `paint` makes it when it is not there. */
		get(name: string, paint: () => Promise<ImageBitmap[]>): Promise<ImageBitmap[]> {
			const land = lands.get(name) ?? paint();
			// The one that was used last is the last one to go.
			lands.delete(name);
			lands.set(name, land);
			land.catch(() => lands.delete(name));
			for (const old of [...lands.keys()].slice(0, -most))
				if (old !== showing && old !== name) drop(old);
			return land;
		},
		/** Says which landscape is on the canvas now. */
		show(name: string) {
			showing = name;
		},
		/** The page closes. */
		clear() {
			for (const name of [...lands.keys()]) drop(name);
		}
	};
}
/** What `keptLands` gives. */
export type KeptLands = ReturnType<typeof keptLands>;
