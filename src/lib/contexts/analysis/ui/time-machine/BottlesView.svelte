<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Bottles: the other day's bottle left, today's right, on the land TIME.bottles draws — a road
	// through the woods for a ride, a track for a run. Taller is fitter against the fittest day of
	// the shown year, fuller is fresher. Fitness and form count every sport, so the sport only
	// changes the scene. The name pins stay the page's own.
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { observeHeight } from '$lib/ui/height';
	import { TIME } from '$lib/ui/art/time.js';
	import type { WATERTIME } from '$lib/ui/art/water-time.js';
	import { waterDrawing, waterSport } from '$lib/ui/art/water-load';
	import type { SportId } from '$lib/shared-kernel/sports';
	import { bottleFill, levelOf } from '../athlete/bottle';
	import type { DayLoad } from './answer';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	let {
		low,
		sport,
		now,
		then,
		other,
		most
	}: {
		/** The height under the words on the picture. */
		low: number;
		/** The chosen sport; it only changes the picture behind. */
		sport: SportId;
		/** Fitness and form of each day; null when the day is outside the history. */
		now: DayLoad | null;
		/** Fitness and form of the other day. */
		then: DayLoad | null;
		/** The date words under the other day's bottle. */
		other: string;
		/** The fittest day of the shown year, the scale the heights read against. */
		most: number;
	} = $props();

	/** The picture's box. */
	let root = $state<HTMLElement>();
	/** The width, in pixels. */
	let w = $state(0);
	/** The height below the words, in pixels. */
	let h = $state(0);
	$effect(() => {
		if (!root) return;
		return observeHeight(root, (height) => (h = height));
	});
	/** How much larger everything is on a wide screen. */
	const u = $derived(w > 700 ? 1.7 : 1);
	/** The height of the whole picture, in pixels. */
	const artH = $derived(low + h);
	/** The floor the bottles stand on, and the height of the fittest day's bottle. */
	const foot = $derived(artH - 58 * Math.min(u, 1.3));
	/** The height of the largest bottle, in pixels. */
	const size = $derived(
		w > 0 ? Math.min(foot - low + (w > 700 ? 60 : -4), ((w * 0.36) / 80) * 232) : 0
	);
	/** The middle of today's bottle. */
	const left = $derived(w * (w > 700 ? 0.36 : 0.27));
	/** The middle of the other bottle. */
	const right = $derived(w * (w > 700 ? 0.72 : 0.74));

	/** The bottle's scale: taller is fitter, and a day without a load keeps the smallest height. */
	const scaleOf = (load: DayLoad | null) =>
		load?.fitness != null && most > 0 ? load.fitness / most : 0.62;
	/** Fuller is fresher; a day without a load is an empty bottle. */
	const fillOf = (load: DayLoad | null) =>
		load ? bottleFill({ ctl: load.fitness, tsb: load.form }) : 0;

	/** Puts a bottle on the floor. */
	const stand = (load: DayLoad | null, x: number) => {
		const s = (size / 232) * scaleOf(load);
		return { s, x: x - 60 * s, y: foot - 232 * s, load };
	};
	/** The two bottles as the drawing wants them: a year ago first, then today. */
	const pair = $derived(
		[stand(then, left), stand(now, right)].map(({ s, x, y, load }) => ({
			x,
			y,
			k: s,
			level: levelOf(fillOf(load), true)
		}))
	);
	/** The water drawing, loaded only for a sport on the water. */
	let waterArt = $state<typeof WATERTIME | null>(null);
	const water = $derived(waterSport(sport) ? sport : null);
	$effect(() => {
		let active = true;
		waterArt = null;
		if (water)
			void waterDrawing(water, 'time').then((art) => {
				if (active) waterArt = art;
			});
		return () => {
			active = false;
		};
	});
	/** The land and both bottles; null until the size is known. */
	const art = $derived.by(() => {
		if (!(w > 0 && h > 0)) return null;
		if (waterSport(sport))
			return waterArt
				? TIME.bottles({
						w,
						h: artH,
						pair,
						run: false,
						behind: waterArt.land[sport]
					})
				: null;
		return TIME.bottles({ w, h: artH, pair, run: sport === 'run' });
	});
</script>

<div class="bottles" bind:this={root} bind:clientWidth={w}>
	{#if art}
		<Drawing {art} box={[0, 0, w, artH]} class="fill" />
		<span class="pin name then" aria-hidden="true" style:left="{left}px">{other}</span>
		<span class="pin name" aria-hidden="true" style:left="{right}px">{m.today}</span>
	{/if}
</div>

<style>
	.bottles {
		position: static;
		flex: 1;
		min-height: 260px;
	}
	.bottles > :global(.fill) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: auto;
		bottom: auto;
	}
	.pin {
		position: absolute;
		bottom: 0.9rem;
		translate: -50%;
		padding: 0 0.7rem;
		border-radius: 99px;
		background: var(--poster-paper);
		color: var(--athlete-ink);
		font-weight: 700;
		line-height: 30px;
		white-space: nowrap;
		pointer-events: none;
	}
	.pin.then {
		background: var(--athlete-ink);
		color: var(--poster-paper);
	}
	@container time (max-height: 43rem) and (max-width: 999px) {
		.bottles {
			min-height: 200px;
		}
	}
</style>
