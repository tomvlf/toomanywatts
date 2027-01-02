<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The picture behind a page that has nothing to show yet, and behind the error page, painted by the
worker over the whole box that it stands in. Until it is there you see the color of its sky. The page
says the same in words, so a screen reader skips it.
-->
<script lang="ts">
	import type { EmptyName } from './empty-lands.js';
	import type { Person } from './figure-files';
	import { paintEmpty } from './scenes';

	let {
		name,
		who,
		words,
		sport = 'ride'
	}: {
		/** The picture. */
		name: EmptyName;
		/** Man or woman, as chosen on the Athlete page. */
		who: Person;
		/** The words on the page, or how far from the top they end: the picture keeps clear of them. */
		words?: HTMLElement | number | undefined;
		/** The chosen sport. */
		sport?: string;
	} = $props();

	/** The sky, or the wall, of every picture. */
	const SKIES: Readonly<Record<EmptyName, string>> = {
		room: 'var(--empty-room)',
		night: 'var(--empty-night)',
		meeting: 'var(--empty-meeting)',
		ending: 'var(--empty-ending)',
		crossing: 'var(--empty-crossing)'
	};

	/** The box in pixels; 0 until it is measured. */
	let w = $state(0);
	let h = $state(0);
	/** The canvas on the page. */
	let canvas = $state<HTMLCanvasElement>();
	$effect(() => {
		const target = canvas;
		if (!target || !w || !h) return;
		let active = true;
		const { top, left } = target.getBoundingClientRect();
		/** Where the words end below and on the right, in pixels of the picture. */
		let [low, right] = [typeof words === 'number' ? words : 0, 0];
		if (typeof words === 'object') {
			low = Math.max(0, words.getBoundingClientRect().bottom - top);
			// A paragraph is as wide as its column, so look at the lines themselves.
			const line = document.createRange();
			for (const part of words.querySelectorAll('h1, h2, p, a, button')) {
				line.selectNodeContents(part);
				right = Math.max(right, line.getBoundingClientRect().right - left);
			}
		}
		const q = Math.min(2, Math.max(1, devicePixelRatio || 1));
		paintEmpty({ name, w, h, q, low, right, sport }, who).then(
			(picture) => {
				if (!active) return;
				[target.width, target.height] = [picture.width, picture.height];
				target.getContext('2d')!.drawImage(picture, 0, 0);
			},
			// Without the painting the color of the sky stays.
			() => undefined
		);
		return () => {
			active = false;
		};
	});
</script>

<div
	class="empty-land"
	aria-hidden="true"
	style:background={SKIES[name]}
	bind:clientWidth={w}
	bind:clientHeight={h}
>
	<canvas bind:this={canvas}></canvas>
</div>

<style>
	.empty-land {
		position: absolute;
		inset: 0;
		overflow: hidden;
	}
	canvas {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
