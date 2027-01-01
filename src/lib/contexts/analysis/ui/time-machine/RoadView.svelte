<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Climbs and races: the place's landscape fills the picture under the words, and two badges ride
	// up its road, the faster one at the flag. The gap is said in the page's words, not on the
	// picture. The landscape is TIME.place of src/lib/ui/art; the badges stay the page's own.
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { observeHeight } from '$lib/ui/height';
	import { TIME, type TimePlace } from '$lib/ui/art/time.js';
	import type { WATERTIME } from '$lib/ui/art/water-time.js';
	import { isWaterGoal, waterDrawing, waterSport } from '$lib/ui/art/water-load';
	import type { SportId } from '$lib/shared-kernel/sports';
	import type { Place } from '../../application/queries/time-machine';
	import Badge from './Badge.svelte';
	import { mountOf, placeRoad } from './places';
	import { ease, race, spotAt } from './road';

	let {
		low,
		sport,
		place,
		now,
		then,
		start
	}: {
		/** The height under the words on the picture. */
		low: number;
		/** The chosen sport. */
		sport: SportId;
		/** The chosen climb or race. */
		place: Place;
		/** Estimated seconds; null leaves that rider out. */
		now: number | null;
		/** The same for the other day. */
		then: number | null;
		/** A new object starts a new race, or puts both where they end without one. */
		start: Readonly<{ race: boolean }>;
	} = $props();

	/** How long the race on screen lasts, in milliseconds. */
	const RACE_MS = 1400;
	/** The picture's box. */
	let root = $state<HTMLElement>();
	/** The width, in pixels. */
	let w = $state(0);
	/** The height, in pixels. */
	let h = $state(0);
	/** How far the race is; 1 is at the flag. */
	let t = $state(1);

	$effect(() => {
		if (!root) return;
		return observeHeight(root, (height) => (h = height));
	});

	$effect(() => {
		if (!start.race || matchMedia('(prefers-reduced-motion: reduce)').matches) {
			t = 1;
			return;
		}
		t = 0;
		let frame = 0;
		let from: number | null = null;
		/** One step of the race. */
		const step = (at: number) => {
			from ??= at;
			t = Math.min(1, (at - from) / RACE_MS);
			if (t < 1) frame = requestAnimationFrame(step);
		};
		frame = requestAnimationFrame(step);
		return () => cancelAnimationFrame(frame);
	});

	/** The height of the whole picture, in pixels. */
	const artH = $derived(low + h);
	/** The road the badges ride; only a new place or size draws the landscape again. */
	const scene = $derived(w > 0 && h > 0 ? placeRoad(place.id, w, h) : null);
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
	/** The landscape, drawn for the whole picture with the road's own box under the words. */
	const art = $derived.by(() => {
		if (!scene) return null;
		const room = {
			w,
			h: artH,
			top: low,
			u: w > 500 ? 1.89 : 1,
			road: scene.points.map(([x, y]) => ({ x, y, w: scene.wide(y) / 2 })),
			mount: mountOf(place.id, w, h)
		};
		if (waterSport(sport) && isWaterGoal(place.id))
			return waterArt?.place(place.id, room) ?? null;
		return TIME.place(place.id as TimePlace, room);
	});
	/** Where both riders are on the road. */
	const both = $derived(race(now, then, ease(t)));
	/** Today is a little larger. */
	const size = $derived(scene ? Math.min(24, Math.max(14, 17 * scene.u)) : 0);
	/** The two badges on the road. */
	const riders = $derived(
		scene
			? [
					{ who: 'then' as const, share: both.then, r: size * 0.9 },
					{ who: 'now' as const, share: both.now, r: size }
				].flatMap(({ who, share, r }) =>
					share === null ? [] : [{ who, r, at: spotAt(scene, share) }]
				)
			: []
	);
</script>

<div class="road" bind:this={root} bind:clientWidth={w}>
	{#if art && scene}
		<Drawing {art} box={[0, 0, w, artH]} class="fill" />
		<svg viewBox="0 0 {w} {artH}" aria-hidden="true" class="badges">
			<g transform="translate(0 {low})">
				{#each riders as { who, r, at } (who)}
					<Badge {who} {sport} x={at[0]} y={at[1]} {r} />
				{/each}
			</g>
		</svg>
	{/if}
</div>

<style>
	.road {
		position: static;
		flex: 1;
		min-height: 200px;
	}
	.road > :global(.fill),
	.road > .badges {
		position: absolute;
		inset: 0;
		width: 100%;
		height: auto;
		bottom: auto;
	}
	@container time (max-height: 43rem) and (max-width: 999px) {
		.road {
			min-height: 170px;
		}
	}
</style>
