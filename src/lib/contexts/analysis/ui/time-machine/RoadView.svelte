<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// A known climb or race with both of you on it: the faster one at the flag, the other where
	// they would be at that moment.
	import Shapes from '$lib/ui/poster/Shapes.svelte';
	import type { SportId } from '$lib/shared-kernel/sports';
	import type { Place } from '../../application/queries/time-machine';
	import SportIcon from '../athlete/SportIcon.svelte';
	import { poster } from './places';
	import { dots, ease, gapSpot, race, spotAt, STEPS, strip } from './road';
	import { gapText, placeText, raceText } from './words';

	let {
		sport,
		places,
		place,
		now,
		then,
		todaysWeight,
		other,
		start,
		onPlace
	}: {
		sport: SportId;
		places: readonly Place[];
		place: Place;
		/** Estimated seconds; null leaves that rider out. */
		now: number | null;
		then: number | null;
		/** The other one's time rests on today's weight. */
		todaysWeight: boolean;
		/** Who the other one is: "A year ago". */
		other: string;
		/** A new object starts a new race, or puts both where they end without one. */
		start: Readonly<{ race: boolean }>;
		onPlace: (id: string) => void;
	} = $props();

	const RACE_MS = 1400;
	const uid = $props.id();
	let w = $state(0);
	let h = $state(0);
	let label = $state(0);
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
		const step = (at: number) => {
			from ??= at;
			t = Math.min(1, (at - from) / RACE_MS);
			if (t < 1) frame = requestAnimationFrame(step);
		};
		frame = requestAnimationFrame(step);
		return () => cancelAnimationFrame(frame);
	});

	const id = $derived(place.id);
	/** Only a new place or size draws the poster again; a drag moves what is on the road. */
	const scene = $derived(w > 0 && h > 0 ? poster(id, w, h) : null);
	const both = $derived(race(now, then, ease(t)));
	const back = $derived(Math.round(both.last * STEPS));
	/** Today is a little larger. */
	const size = $derived(scene ? Math.min(24, Math.max(13, 17 * scene.u)) : 0);
	const riders = $derived(
		scene
			? [
					{ who: 'then', share: both.then, r: size * 0.88 },
					{ who: 'now', share: both.now, r: size }
				].flatMap(({ who, share, r }) =>
					share === null ? [] : [{ who, r, at: spotAt(scene, share) }]
				)
			: []
	);
	const gap = $derived(gapText(now, then));
	const gapAt = $derived(scene ? gapSpot(scene, both.last, { w, h }, label, size) : null);
	const tint = (role: string) => `var(--poster-${id}-${role})`;

	let chips = $state<HTMLElement>();
	$effect(() => {
		void id;
		// Not scrollIntoView: that could move the page as well.
		const chip = chips?.querySelector<HTMLElement>('[aria-pressed="true"]');
		if (chips && chip)
			chips.scrollTo({ left: chip.offsetLeft - (chips.clientWidth - chip.offsetWidth) / 2 });
	});
</script>

<div
	class="land"
	style:--sky-1={tint('sky-1')}
	style:--sky-2={tint('sky-2')}
	style:--ink={tint('ink')}
	bind:clientWidth={w}
	bind:clientHeight={h}
>
	{#if scene}
		<svg viewBox="0 0 {w} {h}" aria-hidden="true">
			{#each scene.art as { shapes, clip }, index (index)}
				{#if clip}
					<clipPath id="{uid}-{index}"><path d={clip} /></clipPath>
					<g clip-path="url(#{uid}-{index})"><Shapes {shapes} /></g>
				{:else}
					<Shapes {shapes} />
				{/if}
			{/each}
			<path d={strip(scene, back, 1.6 * scene.u)} fill={tint('edge')} />
			<path d={strip(scene, back, 0)} fill={tint('road')} />
			<path
				class="ahead"
				d={dots(scene, back)}
				fill={tint('road')}
				stroke={tint('edge')}
				stroke-width={2.4 * scene.u}
			/>
			<Shapes shapes={scene.flag} />
			<Shapes shapes={scene.fore} />
			{#each riders as { who, r, at } (who)}
				<g class={`rider ${who}`} transform="translate({at[0]} {at[1]})">
					<circle class="ring" r={r + 3} />
					<circle {r} />
					<g transform="translate({-r * 0.68} {-r * 0.68})">
						<SportIcon {sport} label="" size={r * 1.36} />
					</g>
				</g>
			{/each}
		</svg>
	{/if}
	<p class="name">
		<b>{place.name}</b>{placeText(place)}
		{#if todaysWeight}<span>with today’s weight</span>{/if}
	</p>
	{#if gap && gapAt}
		<span
			class="gap"
			class:behind={then !== null && now !== null && then > now}
			class:racing={t < 1}
			style:left="{gapAt[0]}px"
			style:top="{gapAt[1]}px"
			bind:offsetWidth={label}
			aria-hidden="true"
		>
			{gap}
		</span>
	{/if}
	<p class="visually-hidden">{raceText(now, then, other)}</p>
</div>
<div
	class="places"
	role="group"
	aria-label="Where"
	style:background={tint('front')}
	bind:this={chips}
>
	{#each places as option (option.id)}
		<button type="button" aria-pressed={option.id === id} onclick={() => onPlace(option.id)}>
			{option.name}
		</button>
	{/each}
</div>

<style>
	.land {
		position: relative;
		flex: 1;
		min-height: 156px;
		background: linear-gradient(var(--sky-1) 25%, var(--sky-2) 70%);
	}
	.land > svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.ahead {
		paint-order: stroke;
	}
	.ring {
		fill: var(--time-then-ink);
	}
	.now {
		fill: var(--time-now);
		color: var(--time-now-ink);
	}
	.then {
		fill: var(--time-then);
		color: var(--time-then-ink);
	}
	.name {
		position: relative;
		margin: 0;
		padding: 0.6rem var(--pad);
		color: var(--ink);
		font-weight: 600;
	}
	.name b {
		display: block;
		font-size: 1.75rem;
		font-weight: 800;
		letter-spacing: -0.03em;
		word-spacing: 0.1em;
		line-height: 1.1;
	}
	/* About the other day, so in its color; on a small phone the snow is right behind it. */
	.name span {
		display: block;
		width: fit-content;
		margin-top: 0.1rem;
		padding: 0 0.6rem;
		border-radius: 99px;
		background: var(--time-then);
		color: var(--time-then-ink);
		font-size: 0.9375rem;
	}
	.gap {
		position: absolute;
		padding: 0 0.7rem;
		border: 2px solid var(--time-then-ink);
		border-radius: 99px;
		background: var(--time-now);
		color: var(--time-now-ink);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		line-height: 28px;
		white-space: nowrap;
	}
	.behind {
		background: var(--time-then);
		color: var(--time-then-ink);
	}
	.racing {
		visibility: hidden;
	}
	.places {
		position: relative;
		display: flex;
		gap: 0.4rem;
		margin-top: -1px;
		padding: 0.6rem var(--pad);
		overflow-x: auto;
		scrollbar-width: none;
	}
	.places button {
		flex: none;
		min-height: 44px;
		padding: 0 1rem;
		border: 0;
		border-radius: 99px;
		background: color-mix(in srgb, var(--poster-paper) 12%, transparent);
		color: var(--poster-paper);
		font-weight: 600;
		white-space: nowrap;
	}
	.places button:focus-visible {
		outline-color: var(--poster-paper);
		outline-offset: -4px;
	}
	.places [aria-pressed='true'] {
		background: var(--poster-paper);
		color: var(--time-band-ink);
	}
	.places [aria-pressed='true']:focus-visible {
		outline-color: var(--time-band-ink);
	}
	@container time (min-width: 43.25rem) {
		.name {
			padding-top: 1.25rem;
		}
		.name b {
			font-size: 2.25rem;
		}
	}
	@media (max-height: 480px) {
		.name {
			padding-top: 0.6rem;
		}
		.name b {
			font-size: 1.5rem;
		}
	}
</style>
