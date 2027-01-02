<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Bottles: the other day's bottle left, today's right, on a wall in the land of the sport. Taller is
	// fitter against the fittest day of the shown year, fuller is fresher. Fitness and form count every
	// sport, so the sport only changes the land.
	import type { Person } from '$lib/ui/art/figure-files';
	import { observeHeight } from '$lib/ui/height';
	import { TIME } from '$lib/ui/art/time.js';
	import type { SportId } from '$lib/shared-kernel/sports';
	import { bottleFill } from '../athlete/bottle';
	import type { DayLoad } from './answer';
	import { sharpness, type Draw, type Shelf } from './shelf';
	import TimeCanvas from './TimeCanvas.svelte';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	let {
		low,
		sport,
		now,
		then,
		other,
		most,
		who,
		shelf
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
		/** Man or woman, as chosen on the Athlete page. */
		who: Person;
		/** The landscapes and pictures of the page. */
		shelf: Shelf;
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

	/** The measured picture; null until the sizes are known. */
	const stage = $derived(
		w && h && low
			? TIME.bottles({
					sport,
					w,
					h: Math.round(low + h),
					q: sharpness(),
					low: Math.round(low)
				})
			: null
	);
	/** Taller is fitter and fuller is fresher; a day without a load is a small empty bottle. */
	const bottle = (load: DayLoad | null) => ({
		high: load?.fitness != null && most > 0 ? load.fitness / most : 0,
		full: load ? bottleFill({ ctl: load.fitness, tsb: load.form }) : 0
	});
	/** Paints both bottles on the wall. */
	const draw = $derived.by((): Draw => {
		const [land, both] = [stage, { then: bottle(then), now: bottle(now) }];
		return (ctx, { layers }) => land && TIME.paintBottles(ctx, land, { layers, ...both });
	});
</script>

<div class="bottles" bind:this={root} bind:clientWidth={w}>
	{#if stage}
		<TimeCanvas scene={stage.scene} poses={[]} {who} {shelf} height={low + h} {draw} />
		{#each [{ name: 'then', text: other, x: stage.at.then }, { name: 'now', text: m.today, x: stage.at.now }] as { name, text, x } (name)}
			<span class="pin {name}" aria-hidden="true" style:left="{x}px" style:top="{stage.names}px">
				{text}
			</span>
		{/each}
	{/if}
</div>

<style>
	.bottles {
		position: static;
		flex: 1;
		min-height: 260px;
	}
	.pin {
		translate: -50% -50%;
	}
	@container time (max-height: 44rem) and (max-width: 999px) {
		.bottles {
			min-height: 170px;
		}
	}
</style>
