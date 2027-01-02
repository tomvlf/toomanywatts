<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
One day of Home as a picture. The place is the kind of day, the mountains are the workout, the pose is the
effort, the bottle is form and the road sign is the goal. All of it also stands in words, so a screen
reader skips the drawing. A worker paints the land, and this page copies it with you in it onto one
canvas. When another day is chosen the land moves past and you ride on.
-->
<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { HOME, type HomeDay, type HomePerson, type HomeStage } from '$lib/ui/art/home.js';
	import { figureUrl } from '$lib/ui/art/figure-files';
	import { readPicture } from '$lib/ui/art/painter';
	import { paintDay, paintHedge } from '$lib/ui/art/scenes';
	import { SIDES } from '$lib/ui/art/sides.js';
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
		sport = 'ride',
		water,
		goal = null,
		form = null,
		foot,
		free,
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
		/** The first sport of the plan, for the day of the goal. */
		sport?: string;
		/** How full the bottle with your form is, from 0 to 1. */
		water: number;
		/** The goal still to come, and the page it opens; null without one. */
		goal?: Readonly<{ name: string; when: string; href: string }> | null;
		/** The form of today in a word, and the page it opens; null when it is not known. */
		form?: Readonly<{ word: string; href: string }> | null;
		/** The top of the card over the picture, in pixels. */
		foot: number;
		/** The width that the card beside the picture leaves free, in pixels. */
		free: number;
		/** Report the title block's height so the phone card never covers it. */
		reportWords: (height: number) => void;
		/** Whether the card stands beside the picture. */
		wide: boolean;
		/** The ride is starting: you set off. */
		leaving?: boolean;
		/** Called after a swipe: 1 for the next day, -1 for the one before. */
		onstep?: (way: 1 | -1) => void;
	} = $props();

	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();
	/** How long the way to another day, riding in and setting off last, in ms. */
	const [RIDE_MS, ARRIVE_MS, LEAVE_MS] = [1300, 950, 540];
	/** How many turns of the pedals or strokes fit in the way to another day. */
	const TURNS = 2.4;
	/** The size of the picture, in pixels. */
	let w = $state(0);
	let h = $state(0);
	/** The height of the words above it, in pixels. */
	let words = $state(0);
	$effect(() => reportWords(words));
	/** How wide the title and the line under it are, in pixels. */
	let titled = $state(0);
	let lined = $state(0);
	/** The size of the bubble with the form and of the sign with the goal, in pixels. */
	let sayW = $state(0);
	let sayH = $state(0);
	let signW = $state(0);
	let signH = $state(0);
	/** The canvas with the picture. */
	let canvas = $state<HTMLCanvasElement>();

	/** The measured day; null until the sizes are known. */
	const stage = $derived(
		w && h && words
			? HOME.stage(
					{ sport, ...view.look },
					// More than two pixels for one of the page cannot be seen, and costs a phone dearly.
					{ w, h, free, foot, words, wide, q: Math.min(2, Math.max(1, devicePixelRatio || 1)) }
				)
			: null
	);
	/** A picture with the same name is the same picture. */
	const nameOf = (now: HomeStage) => JSON.stringify([who, now.figure, now.scene]);
	/** Where the words go. */
	const spots = $derived(
		stage &&
			HOME.words(stage, {
				sign: goal && signW ? [signW, signH] : null,
				says: form && sayW ? [sayW, sayH] : null,
				reach: Math.max(titled, lined) + (wide ? 40 : 20)
			})
	);
	/** On a low picture there is no room for the watts. */
	const roomy = $derived(wide || h >= 620);
	/** The words above the mountains, where they cover nothing else. */
	const labels = $derived.by(() => {
		if (!spots || !stage) return [];
		const taken = [...spots.taken];
		const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
		return labelsOn(names, spots.tops, free)
			.map((label, i) => ({ ...label, first: !i }))
			.filter(({ text, x, y, first }) => {
				const half = (text.length * (wide ? 10.5 : 8.4) * rem) / 2;
				const high = (wide ? 24 : 18) * rem * (target && first && roomy ? 2 : 1);
				const own = [x - half, y - high, x + half, y] as const;
				const clear = y - high > words - 8 && !taken.some((box) => HOME.hit(own, box));
				if (clear) taken.push(own);
				return clear;
			});
	});

	/** A day with its pictures, its name and its number in the week. */
	type Ready = HomeDay & Readonly<{ name: string; at: number }>;
	/** The day on the canvas; null until the first one is painted. */
	let shown = $state.raw<Ready | null>(null);
	/** The day you are on your way to; null while you stand still. */
	let coming = $state.raw<Ready | null>(null);
	/** Whether the painting failed: then the words stand on a plain sky. */
	let failed = $state(false);
	/** Whether the words belong to what is on the canvas. */
	const settled = $derived(
		failed || (!coming && !!stage && !!shown && shown.name === nameOf(stage) && shown.at === at)
	);
	/** The colors behind the picture and of the words on it. */
	const look = $derived(failed ? stage : (coming?.now ?? shown?.now ?? stage));

	/** The next step of a movement. */
	let step = 0;
	/** Counts the questions to the worker: only the last one counts. */
	let asked = 0;
	/** Whether the page is still open. */
	let open = true;
	onDestroy(() => {
		open = false;
		cancelAnimationFrame(step);
		reportWords(0);
		for (const day of [shown, coming]) release(day);
	});
	/** Gives the memory of a picture back. */
	function release(day: Ready | null) {
		for (const layer of day?.layers ?? []) layer.close();
	}
	/** Whether the athlete asked for less movement. */
	const quiet = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	/** The canvas to paint on, as large as this day needs it. */
	function brush({ view: { w: wide, h: high, q } }: HomeStage) {
		const [W, H] = [Math.round(wide * q), Math.round(high * q)];
		if (canvas!.width !== W || canvas!.height !== H) [canvas!.width, canvas!.height] = [W, H];
		const ctx = canvas!.getContext('2d', { alpha: false })!;
		ctx.setTransform(q, 0, 0, q, 0, 0);
		return ctx;
	}
	/** Calls `paint` for every frame of a movement, with the share of it that is over. */
	function move(ms: number, paint: (share: number) => void, done: () => void) {
		cancelAnimationFrame(step);
		const start = performance.now();
		/** Paints one frame and asks for the next. */
		const next = (time: number) => {
			const share = (time - start) / ms;
			if (share >= 1) return done();
			paint(Math.max(0, share));
			step = requestAnimationFrame(next);
		};
		step = requestAnimationFrame(next);
	}
	/** The pictures of you that were read last: two days often share them. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a store the picture does not follow
	const read = new Map<string, Promise<ImageBitmap | null>>();
	/** One picture of you, or null when it cannot be read: the land is there without it too. */
	function pictureOf(name: string): Promise<ImageBitmap | null> {
		const known = read.get(name);
		if (known) return known;
		const made = readPicture(figureUrl(name)).then(
			([picture]) => picture!,
			() => {
				read.delete(name);
				return null;
			}
		);
		read.set(name, made);
		// The standing and the moving pictures of three days.
		const [oldest] = read.keys();
		if (read.size > 6 && oldest !== undefined) read.delete(oldest);
		return made;
	}
	/** Asks for everything that a day needs, and shows it when it is there. */
	async function prepare(now: HomeStage, name: string, day: number) {
		const mine = ++asked;
		const { figure } = now;
		const inMotion = figure && (HOME.MOVING[figure] ?? figure);
		const bike = now.scene.place === 'rest' ? figureUrl(`side-bike-${who}`) : null;
		let moves: ImageBitmap | null = null;
		const running =
			inMotion && SIDES.POSES[inMotion].moves
				? pictureOf(`side-${inMotion}-moves-${who}`).then((sheet) => (moves = sheet))
				: null;
		let layers: ImageBitmap[];
		let picture: ImageBitmap | null;
		try {
			[layers, picture] = await Promise.all([
				paintDay(now.scene, bike),
				figure ? pictureOf(`side-${figure}-${who}`) : null,
				// On the way to another day you have to move; on opening that is only nice to have.
				shown && shown.at !== day ? running : null
			]);
		} catch {
			if (mine === asked && open) failed = true;
			return;
		}
		if (mine !== asked || !open) return layers.forEach((layer) => layer.close());
		failed = false;
		const ready = { now, layers, picture, moves, name, at: day };
		const before = coming ?? shown;
		const { view: old } = before?.now ?? now;
		const travels =
			before && before.at !== day && old.w === now.view.w && old.h === now.view.h && !quiet();
		cancelAnimationFrame(step);
		if (!before) return arrive(ready);
		if (!travels) return settle(ready);
		if (coming) settle(coming);
		const hedge = await paintHedge({ k: now.view.k, q: now.view.q, floor: now.floor }).catch(
			() => null
		);
		if (mine !== asked || !open) return release(ready);
		coming = ready;
		const ctx = brush(now);
		move(
			RIDE_MS,
			(share) => {
				const t = share < 0.5 ? 2 * share * share : 1 - 2 * (1 - share) ** 2;
				HOME.between(ctx, before, ready, { t, phase: t * TURNS, hedge });
			},
			() => settle(ready)
		);
	}
	/** Makes this the day on the canvas. */
	function settle(day: Ready) {
		cancelAnimationFrame(step);
		const before = shown;
		shown = day;
		coming = null;
		if (before !== day) release(before);
	}
	/** The page opens: you ride in. */
	function arrive(day: Ready) {
		const { now, layers, moves } = day;
		if (!moves || quiet()) return settle(day);
		coming = day;
		const ctx = brush(now);
		move(
			ARRIVE_MS,
			(share) => {
				const left = (1 - share) ** 3;
				HOME.still(ctx, now, {
					layers,
					picture: moves,
					phase: -left * TURNS,
					aside: -left * 0.75 * now.view.w
				});
			},
			() => settle(day)
		);
	}
	$effect(() => {
		const now = stage;
		if (!now || !canvas) return;
		const [name, day] = [nameOf(now), at];
		untrack(() => {
			const last = coming ?? shown;
			if (last?.name === name && last.at === day) return;
			void prepare(now, name, day);
		});
	});
	// Everything stands still: the day, you, and the pole under the sign.
	$effect(() => {
		if (!shown || coming || leaving) return;
		const { now, layers, picture } = shown;
		HOME.still(brush(now), now, { layers, picture, board: settled ? spots?.board : null });
	});
	// Start: you set off.
	$effect(() => {
		if (!leaving || !shown) return;
		const { now, layers, moves } = shown;
		if (!moves) return;
		const ctx = brush(now);
		move(
			LEAVE_MS,
			(share) => {
				const far = share ** 2.2;
				const aside = far * 1.1 * now.view.w;
				HOME.still(ctx, now, { layers, picture: moves, phase: far * TURNS, aside });
			},
			() => undefined
		);
	});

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
	class={['pic', { wide, moving: !settled }]}
	aria-label={m.day_today}
	bind:clientWidth={w}
	bind:clientHeight={h}
	style:--ink={look?.ink}
	style:--sky={look?.sky}
	style:--floor={look?.floor}
	style:--free="{free}px"
	onpointerdown={(event) => (from = [event.clientX, event.clientY])}
	onpointerup={pointerup}
	onpointercancel={() => (from = null)}
>
	<canvas bind:this={canvas} class={{ there: !!shown || !!coming }} aria-hidden="true"></canvas>

	<div class="words" bind:offsetHeight={words}>
		<h1 bind:offsetWidth={titled}>{view.title}</h1>
		<p bind:offsetWidth={lined}>{view.line}</p>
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

	{#each labels as { text, x, y, first }, i (i)}
		<span class="peak" aria-hidden="true" style:left="{x}px" style:top="{y}px">
			{text}{#if target && first && roomy}<small>{target}</small>{/if}
		</span>
	{/each}
	{#if goal && (spots?.board || !signW)}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- the route resolves it -->
		<a
			class={['sign', { hidden: !spots?.board }]}
			href={goal.href}
			aria-label="{goal.name} {goal.when}"
			bind:offsetWidth={signW}
			bind:offsetHeight={signH}
			style:left="{spots?.board?.x ?? 0}px"
			style:top="{spots?.board?.y ?? 0}px"
		>
			<b>{goal.when}</b>
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/if}
	{#if form && (spots?.bubble || !sayW)}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- the route resolves it -->
		<a
			class={['says', { hidden: !spots?.bubble }]}
			href={form.href}
			aria-label={m.form_label(form.word)}
			bind:offsetWidth={sayW}
			bind:offsetHeight={sayH}
			style:left="{spots?.bubble?.x ?? 0}px"
			style:top="{spots?.bubble?.y ?? 0}px"
			style:--tail="{spots?.bubble?.tail ?? 0}px"
		>
			<span class="bottle"><Drawing art={HOME.bottle(water)} box={[-6, -25, 12, 26]} /></span>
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
		/* The colors of the place, until its picture is painted. */
		background: linear-gradient(var(--sky) 55%, var(--floor) 90%);
		color: var(--ink);
		touch-action: pan-y;
	}
	canvas {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
		opacity: 0;
	}
	canvas.there {
		opacity: 1;
	}
	.words {
		position: absolute;
		inset: 0 0 auto;
		padding: 1.25rem 1.25rem 0;
		pointer-events: none;
	}
	.wide .words {
		width: var(--free);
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
		font-weight: 600;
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
	/* What a mountain is, on its top. */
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
		font-weight: 600;
	}
	.wide .peak {
		font-size: 1.1875rem;
	}
	.wide .peak small {
		font-size: 1rem;
	}
	/* The goal: a green road sign with the days left, and the chequered flag on top. */
	.sign {
		position: absolute;
		box-sizing: border-box;
		display: grid;
		place-items: center;
		min-width: 66px;
		padding: 15px 12px 7px;
		border: 2px solid var(--home-sign);
		border-radius: 10px;
		background:
			repeating-conic-gradient(var(--poster-ink) 0 25%, var(--poster-paper) 0 50%) 3px 3px / 8px 8px
				repeat-x,
			var(--home-sign);
		background-clip: padding-box;
		color: var(--poster-paper);
		text-align: center;
		text-decoration: none;
		box-shadow:
			inset 0 0 0 2px var(--poster-paper),
			0 5px 12px var(--color-lift-soft);
	}
	.sign b {
		display: block;
		width: min-content;
		font-size: 0.9rem;
		font-weight: 650;
		line-height: 1.05;
	}
	.sign b::first-line {
		font-size: 1.45rem;
		font-weight: 800;
	}
	.wide .sign b {
		font-size: 1.05rem;
	}
	.wide .sign b::first-line {
		font-size: 1.9rem;
	}
	/* What the body says, with the bottle: a full bottle is a fresh athlete. */
	.says {
		position: absolute;
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		min-height: 44px;
		padding: 0 0.9rem 0 0.6rem;
		border-radius: 22px;
		background: var(--poster-paper);
		color: var(--poster-ink);
		font-weight: 700;
		white-space: nowrap;
		text-decoration: none;
		box-shadow: 0 4px 14px var(--color-lift-soft);
	}
	.wide .says {
		min-height: 48px;
		font-size: 1.125rem;
	}
	/* Its point, at the head. */
	.says::after {
		content: '';
		position: absolute;
		left: calc(var(--tail) - 8px);
		top: calc(100% - 9px);
		width: 16px;
		height: 16px;
		background: inherit;
		clip-path: polygon(0 30%, 100% 30%, 64% 100%);
	}
	.hidden {
		visibility: hidden;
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
	/* On the way the words wait for the place they belong to. */
	.moving :is(.peak, .sign, .says) {
		opacity: 0;
	}
	@media (prefers-reduced-motion: no-preference) {
		.peak,
		.sign,
		.says {
			transition: opacity 0.2s;
		}
		canvas {
			transition: opacity 0.25s;
		}
	}
</style>
