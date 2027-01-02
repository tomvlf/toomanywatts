<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The cat in the Athlete room. It swings its tail and blinks once after the page opens and then sits
still, because nothing in the app keeps moving by itself. With less motion it never moves.
-->
<script lang="ts">
	import { ATHLETE } from '$lib/ui/art/athlete.js';
	import { figureUrl } from '$lib/ui/art/figure-files';

	let {
		width,
		height
	}: {
		/** How wide the cat is on the page, in pixels. */
		width: number;
		/** How high it is, in pixels. */
		height: number;
	} = $props();

	/** The canvas the cat is painted on. */
	let canvas: HTMLCanvasElement;
	/** The cat with open and with closed eyes, and the frames of its tail; null until they are read. */
	let pictures = $state.raw<readonly [HTMLImageElement, HTMLImageElement] | null>(null);

	/** Reads one picture. */
	const read = async (name: string) => {
		const image = new Image();
		image.src = figureUrl(name);
		await image.decode();
		return image;
	};
	$effect(() => {
		let here = true;
		Promise.all([read('cat'), read('tail')])
			.then((both) => {
				if (here) pictures = both;
			})
			// Without its pictures the room simply has no cat.
			.catch(() => undefined);
		return () => {
			here = false;
		};
	});

	/** Paints the cat with one frame of its tail. */
	const paint = (
		[whole, tail]: readonly [HTMLImageElement, HTMLImageElement],
		frame: number,
		shut: boolean
	) => {
		const c = canvas.getContext('2d')!;
		const [left, top, wide] = ATHLETE.CAT;
		const { box, frames, columns } = ATHLETE.TAIL;
		const k = canvas.width / wide;
		c.clearRect(0, 0, canvas.width, canvas.height);
		const half = whole.width / 2;
		c.drawImage(whole, shut ? half : 0, 0, half, whole.height, 0, 0, canvas.width, canvas.height);
		const place = [(box[0] - left) * k, (box[1] - top) * k, box[2] * k, box[3] * k] as const;
		const [w, h] = [tail.width / columns, tail.height / (frames / columns)];
		c.clearRect(...place);
		c.drawImage(tail, (frame % columns) * w, Math.floor(frame / columns) * h, w, h, ...place);
	};

	/** The tail has swung once since the page opened. */
	let swung = false;
	$effect(() => {
		if (!pictures) return;
		const both = pictures;
		const sharp = Math.min(devicePixelRatio || 1, 2);
		canvas.width = Math.round(width * sharp);
		canvas.height = Math.round(height * sharp);
		paint(both, 0, false);
		if (swung || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const { frames } = ATHLETE.TAIL;
		const began = performance.now() + 600;
		let waiting = 0;
		/** One step of the swing (2.5 seconds), and a blink near its end. */
		const step = (now: number) => {
			const t = Math.max(0, now - began) / 2500;
			swung = t >= 1;
			const eased = Math.min(1, t) ** 2 * (3 - 2 * Math.min(1, t));
			paint(both, Math.floor(eased * frames) % frames, t > 0.8 && t < 0.87);
			if (!swung) waiting = requestAnimationFrame(step);
		};
		waiting = requestAnimationFrame(step);
		return () => cancelAnimationFrame(waiting);
	});
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
	canvas {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
