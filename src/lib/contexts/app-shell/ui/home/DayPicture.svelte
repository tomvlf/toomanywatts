<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
One day of Home as a picture. The place is the kind of day, the hills are the workout, the pose is the
effort, the bottle is form and the road sign is the goal. All of it also stands in words, so a screen
reader skips the drawing. When another day is chosen the land moves past and the rider rides on.
-->
<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { HOME, type HomePerson, type HomePicture } from '$lib/ui/art/home.js';
	import type { WATER } from '$lib/ui/art/water.js';
	import { waterDrawing, waterKind } from '$lib/ui/art/water-load';
	import { messages } from '../messages';
	import type { DayView } from './day-view';
	import { labelsOn, type HillName } from './hills';

	let {
		at,
		view,
		names,
		target = '',
		said = '',
		warning = null,
		who,
		water,
		goal = null,
		form = null,
		foot,
		reportWords,
		wide,
		leaving = false,
		onstep
	}: {
		/** The day in this week, from 0 to 6. */
		at: number;
		/** The picture of the day and its words. */
		view: DayView;
		/** What stands above the hills. */
		names: readonly HillName[];
		/** The watts of the first hill, such as "230 W"; empty when they are not known. */
		target?: string;
		/** The name of the workout, which only a screen reader hears; everyone else sees its hills. */
		said?: string;
		/** Something to watch out for; null when there is nothing. */
		warning?: string | null;
		/** Man or woman, as chosen on the Athlete page. */
		who: HomePerson;
		/** How full the bottles are, from 0 to 1. */
		water: number;
		/** The goal still to come, and the page it opens; null without one. */
		goal?: Readonly<{ name: string; when: string; href: string }> | null;
		/** The form of today in a word, and the page it opens; null when it is not known. */
		form?: Readonly<{ word: string; href: string }> | null;
		/** The top of the card over the picture, in pixels. */
		foot: number;
		/** Report the title block's height so the phone card never covers it. */
		reportWords: (height: number) => void;
		/** Whether the card stands beside the picture. */
		wide: boolean;
		/** The ride is starting: the rider sets off. */
		leaving?: boolean;
		/** Called after a swipe: 1 for the next day, -1 for the one before. */
		onstep?: (way: 1 | -1) => void;
	} = $props();

	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();
	/** How long the ride to another day lasts, in ms; the style below uses the same time. */
	const RIDE_MS = 720;
	/** The width of the picture, in pixels. */
	let w = $state(0);
	/** The height of the picture, in pixels. */
	let h = $state(0);
	/** The height of the words above it, in pixels. */
	let words = $state(0);
	$effect(() => reportWords(words));
	onDestroy(() => reportWords(0));
	/** The width of the balloon with the form, in pixels. */
	let balloon = $state(0);
	/** Whether the page has just opened: the rider then rides in. */
	let fresh = $state(true);
	/** The water drawing, loaded only for a day on the water. */
	let waterArt = $state<typeof WATER | null>(null);
	const sport = $derived(waterKind(view.look.kind));
	$effect(() => {
		let active = true;
		waterArt = null;
		if (sport)
			void waterDrawing(sport, 'home').then((art) => {
				if (active) waterArt = art;
			});
		return () => {
			active = false;
		};
	});

	/** The drawing; null until the sizes are known. */
	const picture = $derived(
		w && h && words
			? sport
				? (waterArt?.picture(
						{ ...view.look, who, water },
						{ w, h, wide, card: foot, words, sign: !!goal, balloon: form ? balloon : 0 }
					) ?? null)
				: HOME.picture(
						{ ...view.look, who, water },
						{ w, h, wide, card: foot, words, sign: !!goal, balloon: form ? balloon : 0 }
					)
			: null
	);
	/** The words above the hills. */
	const labels = $derived(picture ? labelsOn(names, picture.tops, w) : []);
	/** On a low picture there is no room for the watts. */
	const roomy = $derived(wide || h >= 620);

	/** The picture that moves out, and to which side. */
	let old = $state.raw<Readonly<{ picture: HomePicture; way: 1 | -1 }> | null>(null);
	/** Counts the rides, so that each one starts its own movement. */
	let rides = $state(0);
	/** The last drawn day. */
	let last: Readonly<{ at: number; picture: HomePicture }> | null = null;
	/** Ends the movement. */
	let timer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		if (!picture) return;
		const before = last;
		last = { at, picture };
		if (!before || before.at === at) return;
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		clearTimeout(timer);
		old = { picture: before.picture, way: at > before.at ? 1 : -1 };
		rides++;
		timer = setTimeout(() => (old = null), RIDE_MS);
	});
	onMount(() => {
		const arrived = setTimeout(() => (fresh = false), 1000);
		return () => clearTimeout(arrived);
	});
	onDestroy(() => clearTimeout(timer));

	/** Where a finger went down; null without one. */
	let from: readonly [number, number] | null = null;
	/** A swipe sideways goes to the day beside this one. */
	function pointerup({ clientX, clientY }: PointerEvent) {
		if (!from) return;
		const [x, y] = [clientX - from[0], clientY - from[1]];
		from = null;
		if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.5) onstep?.(x < 0 ? 1 : -1);
	}
</script>

<!-- The swipe is a shortcut: the days of the week are buttons in the card. -->
<section
	class={['pic', { wide, absent: view.look.absent, fresh, ride: old, leaving }]}
	aria-label={m.day_today}
	bind:clientWidth={w}
	bind:clientHeight={h}
	style:--ink={picture?.ink}
	style:--way={old?.way ?? 1}
	onpointerdown={(event) => (from = [event.clientX, event.clientY])}
	onpointerup={pointerup}
	onpointercancel={() => (from = null)}
>
	{#if picture}
		{#key rides}
			{#if old}
				<Drawing art={old.picture.land} box={[0, 0, w, h]} class="layer out" />
				<Drawing art={old.picture.front} box={[0, 0, w, h]} class="layer out" />
			{/if}
			<Drawing art={picture.land} box={[0, 0, w, h]} class="layer land come" />
			{#if old}
				<Drawing
					art={old.picture.rider}
					box={[0, 0, w, h]}
					class="layer {old.picture.stays ? 'out' : 'before'}"
				/>
			{/if}
			<Drawing
				art={picture.rider}
				box={[0, 0, w, h]}
				class="layer who {picture.stays ? 'come' : 'next'}"
			/>
			<Drawing art={picture.front} box={[0, 0, w, h]} class="layer near come" />
		{/key}
	{/if}

	<div class="words" bind:offsetHeight={words}>
		<h1>{view.title}</h1>
		<p>{view.line}</p>
		{#if said}<p class="visually-hidden">{said}</p>{/if}
		{#if warning}
			<p class="care">
				<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
					<path d="M12 4 2.5 20h19zM12 10v4M12 17v.01" />
				</svg>
				{warning}
			</p>
		{/if}
	</div>

	{#if picture}
		{#each labels as { text, x, y }, i (i)}
			<span class="peak" aria-hidden="true" style:left="{x}px" style:top="{y}px">
				{text}{#if target && !i && roomy}<small>{target}</small>{/if}
			</span>
		{/each}
		{#if goal && picture.sign}
			<!-- eslint-disable svelte/no-navigation-without-resolve -- the route resolves it -->
			<a
				class="sign"
				href={goal.href}
				aria-label="{goal.name} {goal.when}"
				style:left="{picture.sign.x}px"
				style:top="{picture.sign.y}px"
				style:--size="{picture.sign.size}px"
			>
				<b>{goal.when}</b>
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{/if}
	{/if}
	{#if form && (!picture || picture.says)}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- the route resolves it -->
		<a
			class={[`says ${picture?.says?.where ?? ''}`, { hidden: !picture }]}
			href={form.href}
			aria-label={m.form_label(form.word)}
			bind:offsetWidth={balloon}
			style:left="{picture?.says?.x ?? 0}px"
			style:top="{picture?.says?.y ?? 0}px"
		>
			<span class="bottle"><Drawing art={HOME.bottle(who, water)} box={[-6, -25, 12, 26]} /></span>
			{form.word}
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/if}
</section>

<style>
	.pic {
		position: absolute;
		inset: 0;
		overflow: hidden;
		color: var(--ink);
		touch-action: pan-y;
	}
	.pic.wide {
		right: 25rem;
	}
	.pic :global(.layer) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
		/* The color of every cast shadow. */
		color: var(--home-shadow);
	}
	.words {
		position: absolute;
		inset: 0 0 auto;
		padding: 1.25rem 1.25rem 0;
		pointer-events: none;
	}
	.wide .words {
		padding: 2.25rem 2.5rem 0;
	}
	.words > * {
		width: fit-content;
	}
	h1 {
		margin: 0;
		max-width: 17rem;
		font-size: clamp(2rem, 10cqw + 1rem, 2.75rem);
		font-weight: 780;
		line-height: 1;
		letter-spacing: -0.04em;
	}
	.wide h1 {
		max-width: none;
		/* The picture is the page without its 25rem panel: a phone on its side gets smaller words. */
		font-size: clamp(2.25rem, calc((100cqw - 25rem) * 0.1), 4.5rem);
	}
	p {
		margin: 0.4rem 0 0;
		font-size: 1.0625rem;
		font-weight: 500;
	}
	.wide p {
		font-size: 1.375rem;
	}
	.words .care {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin-top: 0.5rem;
		padding: 0.35rem 0.7rem;
		border-radius: 12px;
		background: var(--poster-paper);
		color: var(--poster-ink);
		font-weight: 600;
	}
	.care svg {
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	/* What a hill is, on its top. */
	.peak {
		position: absolute;
		translate: -50% -100%;
		font-size: 0.9375rem;
		font-weight: 750;
		line-height: 1.15;
		letter-spacing: -0.02em;
		text-align: center;
		white-space: nowrap;
		pointer-events: none;
	}
	.peak small {
		display: block;
		font-size: 0.875rem;
		font-weight: 550;
	}
	.wide .peak {
		font-size: 1.1875rem;
	}
	.wide .peak small {
		font-size: 1rem;
	}
	/* The goal: a road sign with the days left and the chequered flag on top. */
	.sign {
		position: absolute;
		box-sizing: border-box;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		place-items: center;
		width: var(--size);
		height: var(--size);
		padding-top: calc(var(--size) * 0.14);
		translate: -50% -100%;
		overflow: hidden;
		border: calc(var(--size) * 0.05) solid var(--poster-paper);
		border-radius: 20%;
		background:
			repeating-conic-gradient(var(--poster-ink) 0 25%, var(--poster-paper) 0 50%) 0 0 /
				calc(var(--size) * 0.14) calc(var(--size) * 0.14) repeat-x,
			var(--home-sign);
		background-clip: padding-box;
		color: var(--poster-paper);
		text-align: center;
		text-decoration: none;
		box-shadow: 0 6px 14px var(--color-lift-soft);
	}
	.sign b {
		display: block;
		width: min-content;
		max-width: 100%;
		font-size: max(0.875rem, calc(var(--size) * 0.21));
		font-weight: 650;
		line-height: 0.98;
	}
	.sign b::first-line {
		font-size: calc(var(--size) * 0.42);
		font-weight: 800;
		letter-spacing: -0.04em;
	}
	/* What the body says, with the bottle: a full bottle is a fresh rider. */
	.says {
		position: absolute;
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 44px;
		padding: 0 0.9rem 0 0.6rem;
		translate: -100% -50%;
		border-radius: 16px;
		background: var(--poster-paper);
		color: var(--poster-ink);
		font-weight: 650;
		white-space: nowrap;
		text-decoration: none;
		box-shadow: 0 4px 14px var(--color-lift-soft);
	}
	.wide .says {
		min-height: 48px;
		font-size: 1.125rem;
	}
	.says.hidden {
		visibility: hidden;
	}
	.says::after {
		content: '';
		position: absolute;
		left: 100%;
		top: 50%;
		width: 13px;
		height: 15px;
		translate: -2px -30%;
		background: inherit;
		clip-path: polygon(0 0, 100% 72%, 0 100%);
	}
	.says.after {
		translate: 0 -50%;
	}
	.says.after::after {
		left: auto;
		right: 100%;
		translate: 2px -30%;
		scale: -1 1;
	}
	.says.above {
		translate: -30% -100%;
	}
	.says.above::after {
		left: 30%;
		top: 100%;
		width: 18px;
		height: 13px;
		translate: -50% -2px;
		clip-path: polygon(0 0, 100% 0, 40% 100%);
	}
	.bottle {
		width: 15px;
		height: 32px;
	}
	.sign:focus-visible,
	.says:focus-visible {
		outline: 3px solid var(--poster-ink);
		outline-offset: 2px;
	}
	/* Nobody was there: the place without color, and only the bike. */
	.absent :global(:is(.land, .near)) {
		filter: grayscale(0.82);
	}
	@media (prefers-reduced-motion: no-preference) {
		/* To another day: the land moves past, the rider stays and the wheels turn. */
		.ride :global(.out) {
			animation: leave 0.72s cubic-bezier(0.35, 0.05, 0.2, 1) both;
		}
		.ride :global(.come) {
			animation: come 0.72s cubic-bezier(0.35, 0.05, 0.2, 1) both;
		}
		.ride :global(.land.come) {
			mask: linear-gradient(calc(90deg * var(--way)), transparent, var(--poster-ink) 16%);
		}
		.ride :global(.before) {
			animation: swap 0.5s both;
		}
		.ride :global(.next) {
			animation: fade 0.16s 0.3s linear reverse both;
		}
		.ride :is(.peak, .sign, .says) {
			animation: fade 0.3s 0.26s ease-out reverse both;
		}
		.ride .words {
			animation: fade 0.3s ease-out reverse both;
		}
		.ride :global(.roll),
		.leaving :global(.roll) {
			animation: roll 0.72s cubic-bezier(0.35, 0.05, 0.2, 1);
		}
		/* The page opens: the rider rides in. */
		.fresh :global(.who.next) {
			animation: arrive 0.95s cubic-bezier(0.2, 0.6, 0.2, 1) both;
		}
		.fresh :global(.roll) {
			animation: roll 0.95s cubic-bezier(0.2, 0.6, 0.2, 1);
		}
		.fresh :is(.says, .sign) {
			animation: fade 0.35s 0.6s ease-out reverse both;
		}
		/* Start: the rider sets off. */
		.leaving :global(.who.next) {
			animation: off 0.54s cubic-bezier(0.6, 0, 0.9, 0.5) both;
		}
		.leaving .says {
			visibility: hidden;
		}
	}
	@keyframes come {
		from {
			transform: translateX(calc(100% * var(--way)));
		}
	}
	@keyframes leave {
		to {
			transform: translateX(calc(-70% * var(--way)));
		}
	}
	@keyframes fade {
		to {
			opacity: 0;
		}
	}
	@keyframes swap {
		0%,
		90% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes -global-roll {
		from {
			rotate: calc(-1.6turn * var(--way, 1));
		}
	}
	@keyframes arrive {
		from {
			transform: translateX(-75%);
		}
	}
	@keyframes off {
		to {
			transform: translateX(110%);
		}
	}
</style>
