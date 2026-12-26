<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Bottles: the other day's bottle left, today's right, on Athlete's own scene — a forest road
	// for a ride, a track for a run. Taller is fitter against the fittest day of the shown year,
	// fuller is fresher. Fitness and form count every sport, so the sport only changes the scene.
	// Ported from docs/prototypes/time-machine/1-sunny-side.html and tm.js.
	import type { SportId } from '$lib/shared-kernel/sports';
	import Bottle from '../athlete/Bottle.svelte';
	import { forestScene, trackScene, bottleFill, SCENE_TOKENS } from '../athlete/bottle';
	import type { DayLoad } from './answer';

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

	/** A unique name, so two pictures on one page do not mix. */
	const uid = $props.id();
	/** The width, in pixels. */
	let w = $state(0);
	/** The height, in pixels. */
	let h = $state(0);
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
	/** The parts of the picture behind. */
	const scene = $derived(
		w > 0 && h > 0 ? (sport === 'ride' ? forestScene(w, artH) : trackScene(w, artH)) : []
	);
	/** The colors of that picture. */
	const tokens = $derived(SCENE_TOKENS[sport === 'ride' ? 'ride' : 'run']);

	/** The bottle's scale: taller is fitter, and a day without a load keeps the smallest height. */
	const scaleOf = (load: DayLoad | null) =>
		load?.fitness != null && most > 0 ? load.fitness / most : 0.62;
	/** Fuller is fresher; a day without a load is an empty bottle. */
	const fillOf = (load: DayLoad | null) =>
		load ? bottleFill({ ctl: load.fitness, tsb: load.form }) : 0;

	/** Puts a bottle on the floor. */
	const stand = (load: DayLoad | null, x: number, id: string) => {
		const s = (size / 232) * scaleOf(load);
		return { s, x: x - 60 * s, y: foot - 232 * s, id, load };
	};
	/** The two bottles: the other day on the left, today on the right. */
	const stands = $derived([stand(then, left, `${uid}-then`), stand(now, right, `${uid}-now`)]);
</script>

<div class="bottles" bind:clientWidth={w} bind:clientHeight={h}>
	{#if w > 0 && h > 0}
		<svg viewBox="0 0 {w} {artH}" aria-hidden="true">
			<rect
				width={w}
				height={artH}
				fill="var(--athlete-hero-{sport === 'ride' ? 'ride' : 'run'})"
			/>
			{#each scene as part, i (i)}
				<path d={part.d} fill="var({tokens[part.role] ?? '--athlete-ink'})" />
			{/each}
			{#each stands as stand (stand.id)}
				<ellipse
					cx={stand.x + 60 * stand.s}
					cy={foot}
					rx={50 * stand.s}
					ry={4 * stand.s}
					fill="var(--time-ink)"
					opacity=".25"
				/>
				<g transform="translate({stand.x} {stand.y}) scale({stand.s})">
					<Bottle fill={fillOf(stand.load)} wave clipId={stand.id} />
				</g>
			{/each}
		</svg>
		<span class="pin name then" aria-hidden="true" style:left="{left}px">{other}</span>
		<span class="pin name" aria-hidden="true" style:left="{right}px">Today</span>
	{/if}
</div>

<style>
	.bottles {
		position: static;
		flex: 1;
		min-height: 260px;
	}
	.bottles > svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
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
</style>
