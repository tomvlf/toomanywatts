<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Climbs and races: the land of the place, with both of you in it. You start together and the faster
	// one gets to the top or to the flag; the other one is where you were then. The names with the times
	// go along.
	import type { Person } from '$lib/ui/art/figure-files';
	import { observeHeight } from '$lib/ui/height';
	import { TIME, type RaceName, type TimeWho } from '$lib/ui/art/time.js';
	import type { ClimbName } from '$lib/ui/art/scene-view.js';
	import type { SportId } from '$lib/shared-kernel/sports';
	import type { Place } from '../../application/queries/time-machine';
	import { ease, race } from './road';
	import { sharpness, type Draw, type Shelf } from './shelf';
	import TimeCanvas from './TimeCanvas.svelte';
	import { timeText } from './words';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	let {
		low,
		sport,
		place,
		now,
		then,
		other,
		start,
		who,
		shelf
	}: {
		/** The height under the words on the picture. */
		low: number;
		/** The chosen sport. */
		sport: SportId;
		/** The chosen climb or race. */
		place: Place;
		/** Estimated seconds; null leaves that one out. */
		now: number | null;
		/** The same for the other day. */
		then: number | null;
		/** Who the other one is: "A year ago". */
		other: string;
		/** A new object starts a new race, or puts both where they end without one. */
		start: Readonly<{ race: boolean }>;
		/** Man or woman, as chosen on the Athlete page. */
		who: Person;
		/** The landscapes and pictures of the page. */
		shelf: Shelf;
	} = $props();

	/** How long the race on screen lasts, in milliseconds, and how many turns of the legs fit in it. */
	const [RACE_MS, TURNS] = [1400, 4];
	/** The picture's box. */
	let root = $state<HTMLElement>();
	/** The width, in pixels. */
	let w = $state(0);
	/** The height, in pixels. */
	let h = $state(0);
	$effect(() => {
		if (!root) return;
		return observeHeight(root, (height) => (h = height));
	});
	/** Whether the land is there. */
	let ready = $state(false);
	/** How far the race is; 1 is the end. */
	let t = $state(1);
	/** Whether the athlete asked for less movement. */
	const quiet = matchMedia('(prefers-reduced-motion: reduce)');
	/** The last race that was started: another size of the page does not start it again. */
	let raced: object | null = null;

	$effect(() => {
		if (!ready) return;
		if (!start.race || start === raced || quiet.matches) {
			t = 1;
			return;
		}
		raced = start;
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

	/** The measured land; only a new place or size paints it again. */
	const stage = $derived(
		w && h && low
			? TIME.course({
					name: place.id as ClimbName | RaceName,
					sport,
					w,
					h: Math.round(low + h),
					q: sharpness(),
					low: Math.round(low)
				})
			: null
	);
	/** The size of both names, measured on the page. */
	let sizes = $state({ now: { wide: 0, high: 0 }, then: { wide: 0, high: 0 } });
	/** Who is in the race, the faster one first. */
	const runners = $derived.by(() => {
		const shares = race(now, then);
		return (['now', 'then'] as const)
			.flatMap((name: TimeWho) => {
				const share = shares[name];
				return share === null ? [] : [{ name, share, text: timeText(name === 'now' ? now : then) }];
			})
			.sort((a, b) => b.share - a.share);
	});
	/** Everyone in the race with their place and the place of their name. */
	const people = $derived.by(() => {
		const land = stage;
		if (!land) return [];
		const places = runners.map((one) => ({ ...one, at: land.place(one.name, one.share, ease(t)) }));
		const names = TIME.labels(
			land,
			places.map(({ name, at }) => ({ at, size: [sizes[name].wide, sizes[name].high] })),
			w
		);
		return places.map((one, i) => ({ ...one, label: names[i]! }));
	});
	/** Paints the land with both of you; today is in front. */
	const draw = $derived.by((): Draw => {
		const [land, all] = [stage, [...people].sort((a, b) => (a.name < b.name ? 1 : -1))];
		const phase = t < 1 ? ease(t) * TURNS : null;
		return (ctx, { layers, still, moves }) => {
			if (!land) return;
			const inMotion = phase !== null && all.every(({ at }) => moves(at.figure));
			TIME.paintCourse(ctx, land, {
				layers,
				phase: inMotion ? phase : null,
				people: all.map(({ name, at }) => ({
					at,
					picture: inMotion ? moves(at.figure) : still(at.figure),
					other: name === 'then'
				}))
			});
		};
	});
</script>

<div class="road" bind:this={root} bind:clientWidth={w}>
	{#if stage}
		<TimeCanvas
			scene={stage.scene}
			poses={[stage.figures.then, stage.figures.now]}
			moving={!quiet.matches}
			{who}
			{shelf}
			height={low + h}
			{draw}
			bind:ready
		/>
		{#each people as { name, text, label } (name)}
			<span
				class={['pin', name, { there: ready, two: stage.flag === null && name === 'then' }]}
				aria-hidden="true"
				bind:offsetWidth={sizes[name].wide}
				bind:offsetHeight={sizes[name].high}
				style:translate="{label.left}px {label.top}px"
			>
				{name === 'now' ? m.today : other}
				<b>{text}</b>
			</span>
		{/each}
	{/if}
</div>

<style>
	.road {
		position: static;
		flex: 1;
		min-height: 200px;
	}
	.pin {
		top: 0;
		left: 0;
		visibility: hidden;
	}
	.pin.there {
		visibility: visible;
	}
	/* On a mountain there is more room above each other than beside. */
	.road .pin.two {
		padding-block: 0.25em;
		line-height: 1.35;
	}
	.two b {
		display: block;
	}
	@container time (max-height: 44rem) and (max-width: 999px) {
		.road {
			min-height: 170px;
		}
	}
</style>
