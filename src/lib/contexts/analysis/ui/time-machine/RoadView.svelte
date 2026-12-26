<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Climbs and races: the place's poster fills the picture under the words, and two badges ride
	// up its road, the faster one at the flag. The gap is said in the page's words, not on the
	// picture. Ported from docs/prototypes/time-machine/1-sunny-side.html and tm.js.
	import Shapes from '$lib/ui/poster/Shapes.svelte';
	import type { SportId } from '$lib/shared-kernel/sports';
	import type { Place } from '../../application/queries/time-machine';
	import Badge from './Badge.svelte';
	import { poster } from './places';
	import { ease, race, spotAt, STEPS, strip } from './road';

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
	/** A unique name, so two pictures on one page do not mix. */
	const uid = $props.id();
	/** The width, in pixels. */
	let w = $state(0);
	/** The height, in pixels. */
	let h = $state(0);
	/** How far the race is; 1 is at the flag. */
	let t = $state(1);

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
	/** Only a new place or size draws the poster again; a drag moves what is on the road. */
	const scene = $derived(w > 0 && h > 0 ? poster(place.id, w, h) : null);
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
	/** A color of this place. */
	const tint = (role: string) => `var(--poster-${place.id}-${role})`;
</script>

<div class="road" bind:clientWidth={w} bind:clientHeight={h}>
	{#if scene}
		<svg viewBox="0 0 {w} {artH}" aria-hidden="true">
			<!-- The poster's own sky above it, under the words. -->
			<path d="M0 0H{w}V{low + 2}H0z" fill={tint('sky-1')} />
			<g transform="translate(0 {low})">
				{#each scene.art as { shapes, clip }, index (index)}
					{#if clip}
						<clipPath id="{uid}-{index}"><path d={clip} /></clipPath>
						<g clip-path="url(#{uid}-{index})"><Shapes {shapes} /></g>
					{:else}
						<Shapes {shapes} />
					{/if}
				{/each}
				<path d={strip(scene, STEPS, 1.6 * scene.u)} fill={tint('edge')} />
				<path d={strip(scene, STEPS, 0)} fill={tint('road')} />
				<Shapes shapes={scene.flag} />
				<Shapes shapes={scene.fore} />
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
	.road > svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
</style>
