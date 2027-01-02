// SPDX-License-Identifier: Apache-2.0
/**
 * @file The pictures of people made from bodies in 3D (docs/prototypes/figures-3d makes them): where
 * each file is, and which of them this device keeps. Only the man or the woman is ever shown, so an
 * installed app stores the pictures of the chosen one and not those of both.
 */

/** A man or a woman, as chosen on the Athlete page. */
export type Person = 'man' | 'woman';

/** Every picture file with its address in this version of the app. */
const files = import.meta.glob<string>('./figures/*.webp', {
	eager: true,
	query: '?url',
	import: 'default'
});

/** The store of the pictures on this device; src/service-worker.ts answers from the same one. */
const STORE = 'tmw-figures-v1';

/** The address of a picture, such as `stands-ride-man`. */
export function figureUrl(name: string): string {
	const url = files[`./figures/figure-${name}.webp`];
	if (!url) throw new Error(`No picture of a figure is called ${name}.`);
	return url;
}

/** The pictures the app needs to show this person everywhere, without those of the other one. */
export function figuresOf(who: Person): string[] {
	const other = who === 'man' ? 'woman' : 'man';
	return Object.entries(files)
		.filter(([file]) => !new RegExp(`-${other}(-|\\.)`).test(file))
		.map(([, url]) => url);
}

/**
 * Keeps the pictures of this person on the device, so every page works without internet, and drops
 * those of the other person and of older versions. One file at a time, because it is never urgent.
 * It gives up quietly: a picture that is missing is fetched when a page needs it.
 */
export async function keepFigures(who: Person): Promise<void> {
	if (!('caches' in globalThis)) return;
	try {
		const store = await caches.open(STORE);
		const wanted = new Set(figuresOf(who).map((url) => new URL(url, location.href).href));
		for (const { url } of await store.keys()) {
			if (wanted.has(url)) wanted.delete(url);
			else await store.delete(url);
		}
		for (const url of wanted) await store.add(url);
	} catch {
		// Offline, or no room left: the next start tries again.
	}
}
