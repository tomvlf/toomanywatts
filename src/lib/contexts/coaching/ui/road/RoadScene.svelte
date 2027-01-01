<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { on } from 'svelte/events';
	import { onMount, untrack } from 'svelte';
	import type { RoadSeason, RoadSize, RoadFrame } from './road';
	import { measureRoad, roadFrame, roadRests, spot, weekUnder, goalPlace } from './road';
	import { stoneStop } from './stones';
	import { hours } from '$lib/shared-kernel/format';
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { ROAD } from '$lib/ui/art/road.js';
	import type { GoalLook } from '$lib/ui/art/goals.js';
	import { landOf, loadLand } from '../posters/land';
	import RoadLand from './RoadLand.svelte';
	import CoachIcon from './CoachIcon.svelte';
	import type { PosterId } from '../posters/poster';
	import { phaseName, type Phase } from '../season-chart';
	import { messages } from '../messages';

	/**
	 * The road: a real vertical scroller with a sticky stage. The bike keeps its height;
	 * you pull the road towards you and the land follows. Pure geometry from road.ts;
	 * this component only writes it to the page.
	 */
	let {
		art,
		season,
		goalName,
		goalLabel,
		goalDays,
		weeks,
		currentWeek,
		sport = 'ride',
		who = 'man',
		rideToken = '',
		cardHeight = 0,
		wide = false,
		onWeekChange,
		onStopTap,
		onPlan
	}: {
		/** The poster of the goal. */
		art: PosterId;
		/** The season in the form the road needs. */
		season: RoadSeason;
		/** The name of the goal. */
		goalName: string;
		/** The day of the goal, in words. */
		goalLabel: string;
		/** Days left until the goal. */
		goalDays: number;
		/** The weeks of the plan. */
		weeks: readonly {
			/** The number of the week. */
			n: number;
			/** Planned minutes. */
			minutes: number;
			/** Minutes done; null when nothing is known. */
			done: number | null;
			/** Whether today is in this week. */
			current: boolean;
			/** The phase of the season. */
			phase: Phase;
		}[];
		/** The week with today in it; null before the start and after the end. */
		currentWeek: number | null;
		/** The plan's first sport: the rider and the stop under the bike show it. */
		sport?: string;
		/** Man or woman, as chosen on the Athlete page. */
		who?: 'man' | 'woman';
		/** Height of today's card: on narrow it sets the road's floor (plan section 13). */
		cardHeight?: number;
		/** The page shows the panel beside the road (its own width, not the window's or the road's). */
		wide?: boolean;
		/** Plan id and revision; the opening ride runs once per token. */
		rideToken?: string;
		/** Called when the bike comes to another week. */
		onWeekChange?: (week: number) => void;
		/** Called when a week is tapped. */
		onStopTap?: (week: number) => void;
		/** Called to open the plan. */
		onPlan?: () => void;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** Whether the athlete wants little movement on screen. */
	const calm = $derived(
		typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
	);

	/** The part of the page that scrolls. */
	let pull: HTMLDivElement;
	/** The part that stays in place while it scrolls. */
	let stage: HTMLDivElement;
	/** The height of the heading, in pixels. */
	let headHeight = $state(0);
	/** The width of the road, in pixels. */
	let pullWidth = $state(0);
	/** Its height, in pixels. */
	let pullHeight = $state(0);

	/** The place of the goal, counted in weeks. */
	const goal = $derived(goalPlace(season));
	/** The place of today, counted in weeks. */
	const now = $derived(season.now);

	// The opening ride: how far behind today the bike still is.
	let run = $state(0);
	/** The sizes the road is drawn with; null before the first measurement. */
	let size = $state<RoadSize | null>(null);
	/** Everything to draw now. */
	let frame = $state.raw<RoadFrame | null>(null);
	/** The land, moved directly in the same frame as the road. */
	let landScene = $state<RoadLand>();
	/** The bike's place on the road, kept reactive for the "Back to today" pill. */
	let at = $state(1);
	/** The last week reported to the parent, so a still bike does not re-report. */
	let reported = $state(-1);

	/** Where the bike is, counted in weeks. */
	const place = $derived(() => {
		if (!size || !pull) return now;
		const at = Math.min(goal, Math.max(1, goal - pull.scrollTop / size.step)) - run;
		return at;
	});

	/** Measures the page and sets the length of the road. */
	function measure() {
		if (!pull || !stage) return;
		const w = pull.clientWidth;
		const h = pull.clientHeight;
		size = measureRoad(w, h, cardHeight, headHeight, wide);
		stage.style.height = `${h}px`;
		const track = pull.querySelector('#track') as HTMLDivElement;
		if (track) track.style.height = `${h + (goal - 1) * size.step}px`;
	}

	/** Draws the road at the place of the bike. */
	function draw() {
		if (!size) return;
		at = place();
		frame = roadFrame(size, season, at);
		landScene?.move(at);
		if (riderElement) goalLook.stroke?.(riderElement, at);
		// Report the week under the bike, but not during the opening ride.
		if (run <= 0) {
			const under = weekUnder(season, at);
			if (under !== reported) {
				reported = under;
				onWeekChange?.(under);
			}
		}
	}

	/**
	 * The road got taller or shorter and is not measured yet. The browser has already clamped
	 * the scroll position to the new height, so until then it says nothing about the bike.
	 */
	const unmeasured = () => !size || pull.clientHeight !== size.h;

	/** The number of the drawing that is waiting. */
	let rafId = 0;
	/** Asks for a new drawing, at most once per screen refresh. */
	function redraw() {
		cancelAnimationFrame(rafId);
		rafId = requestAnimationFrame(() => {
			// Leaving the page takes the road away before this frame.
			if (pull && !unmeasured()) draw();
		});
	}

	/** Where the road is rolling to; null once it stands still or a hand takes over. */
	let bound: number | null = null;
	/** The place to keep when the road is measured again: where it is going, else where it stands. */
	const kept = () => bound ?? at + run;

	// Scroll handling: draw at most once per frame; settle when the scroll ends.
	// The 120 ms timer is only for browsers without scrollend: on a slow device two steps of one
	// roll can be further apart, and settling between them would stop it halfway.
	let scrollEndTimer: ReturnType<typeof setTimeout> | null = null;
	/** Draws while the road moves. */
	function onScroll() {
		redraw();
		if ('onscrollend' in window) return;
		if (scrollEndTimer) clearTimeout(scrollEndTimer);
		scrollEndTimer = setTimeout(() => settle(), 120);
	}
	/** Lets the road come to rest when it stops moving. */
	function onScrollEnd() {
		if (scrollEndTimer) clearTimeout(scrollEndTimer);
		scrollEndTimer = null;
		settle();
	}

	// Keyboard navigation
	function onKeydown(event: KeyboardEvent) {
		const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
		if (!by) return;
		event.preventDefault();
		turn(by);
	}

	/** The week the arrow keys are going to; null when they are not used. */
	let aim: number | null = null;
	/** Goes a number of weeks forward or back. */
	function turn(by: number) {
		if (!size) return;
		const rests = roadRests(season);
		const at = place();
		const nearest = rests.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a));
		const idx = rests.indexOf(nearest);
		aim = Math.min(rests.length - 1, Math.max(0, (aim ?? idx) + by));
		goTo(rests[aim]);
	}

	/** Rolls the road to a place. */
	function goTo(at: number, smooth = true) {
		if (!size || !pull) return;
		const rolls = smooth && !calm;
		bound = rolls ? at : null;
		pull.scrollTo({ top: (goal - at) * size.step, behavior: rolls ? 'smooth' : 'instant' });
	}

	// Mouse drag
	let grip: { y: number; top: number } | null = null;
	/** Notes where the mouse takes hold of the road. */
	function onPointerDown(event: PointerEvent) {
		if (!(event.target as Element).closest('button')) bound = null;
		if (event.pointerType === 'mouse' && !(event.target as Element).closest('button')) {
			grip = { y: event.clientY, top: pull.scrollTop };
		}
	}
	/** Moves the road along with the mouse. */
	function onPointerMove(event: PointerEvent) {
		if (grip && pull) pull.scrollTop = grip.top + grip.y - event.clientY;
	}
	/** Lets the road go. */
	function onPointerUp() {
		if (!grip) return;
		grip = null;
		settle();
	}

	/** Brings the bike to the nearest week. */
	function settle() {
		if (grip || run > 0 || !size || unmeasured()) return;
		const at = place();
		// The end of an older scroll can arrive after a new roll began: that roll goes on.
		const rest =
			bound ?? roadRests(season).reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a));
		const there = Math.abs(rest - at) * size.step <= 1.5;
		// Once the road stands still, the next arrow counts from here, not from an older aim.
		if (there || bound === null) aim = null;
		bound = null;
		if (!there) goTo(rest);
	}

	/** Goes to the tapped week and tells the page. */
	function onStopClick(weekIndex: number) {
		const target = weekIndex === currentWeek ? now : weekIndex + 1;
		goTo(target);
		onStopTap?.(weekIndex);
	}

	// Opening ride: once per plan (rideToken), ride from week 1 to today.
	// The raw scroll position starts at today; the ride animates the offset `run`.
	onMount(() => {
		// Layout does not exist yet here (dev-mode styles land after mount): the
		// resize effect positions the road on its first run, when metrics are real.
		draw();
		// A wheel, or a finger that began on a stop and now scrolls, takes the road over.
		const free = () => (bound = null);
		const offs = [on(pull, 'wheel', free, { passive: true }), on(pull, 'pointercancel', free)];
		return () => offs.forEach((off) => off());
	});

	/** The plan whose opening ride has been shown. */
	let ridden = $state('');
	$effect(() => {
		if (!rideToken || rideToken === ridden || !size) return;
		ridden = rideToken;
		if (calm || !season.started) return;
		const began = performance.now();
		/** Draws one step of the opening ride. */
		const ride = (time: number) => {
			if (!pull) return;
			const t = Math.min(1, Math.max(0, (time - began - 150) / 1500));
			const resized = unmeasured();
			if (!resized) {
				run = t < 1 ? (now - 1) * (1 - t) ** 3 : 0;
				draw();
			}
			if (t < 1 || resized) requestAnimationFrame(ride);
		};
		requestAnimationFrame(ride);
	});

	/** Roll the road so the bike stands at the given week (0-based); the week arrows use it. */
	export function goToWeek(week: number) {
		if (!size) return;
		const target = week === currentWeek ? now : Math.min(goal, Math.max(1, week + 1));
		goTo(target);
	}

	/** The heading of the road. */
	let headingEl: HTMLHeadingElement;
	/** Focus the road's heading after a new plan replaces the setup (plan section 8). */
	export function focusHeading() {
		headingEl?.focus({ preventScroll: true });
	}

	// Resize handling. Only the pull's own size re-runs this: measure() writes a new
	// size object and draw() writes the frame, so reading them here would loop.
	$effect(() => {
		// Everything measure() reads from the page; `size` and `at` it writes, so they stay out.
		const known = [pullWidth, pullHeight, cardHeight, headHeight, wide] as const;
		if (known[0] > 0 && known[1] > 0) {
			untrack(() => {
				// First measure: put the bike at today. Later runs keep the place last drawn.
				const stood = size ? kept() : now;
				measure();
				goTo(stood, false);
				draw();
			});
		}
	});

	// A replan can change the weeks under a mounted road, and with them its length. A bike
	// at today stays at today; one elsewhere, or on its way there, keeps its week.
	let drawn: { now: number; season: RoadSeason } | null = null;
	$effect(() => {
		const next = { now, season };
		untrack(() => {
			if (drawn && drawn.season !== season && size) {
				const stood = kept();
				const target = Math.abs(stood - drawn.now) < 0.5 ? now : Math.min(goal, stood);
				aim = null;
				measure();
				goTo(target, false);
				draw();
			}
			drawn = next;
		});
	});

	/** The land of this goal, with its water drawing when it has one. */
	let goalLook = $state<GoalLook>(untrack(() => landOf(art)));
	$effect(() => {
		let active = true;
		goalLook = landOf(art);
		void loadLand(art)
			.then((value) => {
				if (active) goalLook = value;
			})
			.catch(() => {
				if (active) goalLook = landOf(art);
			});
		return () => {
			active = false;
		};
	});

	/** The land of this season: drawn once for each size, after that only moved. */
	const land = $derived.by(() => {
		if (!size) return null;
		const sized = size;
		return ROAD.land({
			size: sized,
			spot: (place, bike) => spot(sized, place, bike),
			goal,
			weeks: season.minutes,
			current: season.current,
			now,
			started: season.started,
			wide,
			look: goalLook
		});
	});
	/** You, seen from behind, with the stroke of a sport on the water. */
	const rider = $derived(goalLook.you?.(who) ?? ROAD.rider(who, sport === 'run'));
	let riderElement = $state<HTMLElement>();
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (a scroll area must take focus, so the arrow keys can move the road) -->
<div
	class="pull"
	bind:this={pull}
	bind:clientWidth={pullWidth}
	bind:clientHeight={pullHeight}
	tabindex="0"
	role="group"
	aria-label={m.road_aria}
	onscroll={onScroll}
	onscrollend={onScrollEnd}
	onkeydown={onKeydown}
	onpointerdown={onPointerDown}
>
	<div id="track">
		<div class="stage" bind:this={stage}>
			{#key land}
				{#if land}<RoadLand bind:this={landScene} {land} {at} split={!!goalLook.water} />{/if}
			{/key}
			<div id="stops">
				{#if frame}
					{#each frame.stops as stop (stop.index)}
						{const place = $derived(
							size ? stoneStop(stop, size, season, at, wide, goalLook.water?.wide ?? 1) : stop
						)}
						{const week = $derived(weeks[stop.index])}
						<button
							class={[
								'stop',
								{
									left: place.left,
									done: stop.index < (currentWeek ?? 0),
									here: stop.here,
									water: !!goalLook.water
								}
							]}
							style:transform="translate({place.x}px, {place.y}px)"
							style:--size="{place.size}px"
							style:--scale={place.size / 40}
							style:--s={stop.scale}
							style:z-index={goalLook.water || stop.here ? 1 : 0}
							aria-current={stop.here ? 'true' : undefined}
							onclick={() => onStopClick(stop.index)}
							aria-label={m.stop_aria(
								stop.index + 1,
								stop.index === currentWeek,
								week ? phaseName(week.phase) : '',
								hours(week?.done ?? null),
								hours(week?.minutes ?? null)
							)}
						>
							<i>
								{#if stop.here}
									<!-- Empty under the bike: the rider marks the place. -->
								{:else if stop.index < (currentWeek ?? 0)}
									<CoachIcon name="check" size={18} />
								{:else}
									{stop.index + 1}
								{/if}
							</i>
							<span style:opacity={stop.opacity}>
								{#if stop.here}
									<b>{m.week_n(stop.index + 1)}</b>
									{m.of_hours(hours(week?.done ?? null), hours(week?.minutes ?? null))}
								{:else if stop.index === currentWeek}
									{m.today}
								{:else}
									{hours(week?.minutes ?? null)}
								{/if}
							</span>
						</button>
					{/each}
				{/if}
			</div>
			{#if frame?.end}
				<p
					class="stop left here"
					id="end"
					style:transform="translate({frame.end.x}px, {frame.end.y}px)"
				>
					<span><b>{goalName}</b>{goalLabel}</span>
				</p>
			{/if}
			{#if frame}
				<span
					class={['rider', { wide, water: !!goalLook.water }]}
					id="rider"
					bind:this={riderElement}
					style:transform="translate({frame.rider.x}px, {frame.rider.y}px) rotate({calm
						? 0
						: frame.rider.turn / 2}deg)"
				>
					<Drawing
						art={rider}
						box={goalLook.water ? [-60, -110, 120, 120] : [-60, -176, 120, 184]}
					/>
				</span>
			{/if}
			<header class="head" bind:clientHeight={headHeight}>
				<div>
					<h1 bind:this={headingEl} tabindex="-1">{goalName}</h1>
					<p>
						{goalDays > 0
							? m.days_to_go(goalDays)
							: goalDays === 0
								? m.today
								: m.days_ago(-goalDays)}
					</p>
				</div>
				<button class="round" aria-label={m.your_plan} onclick={onPlan}>
					<CoachIcon name="plan" />
				</button>
			</header>
			<button
				class="pill back"
				hidden={Math.abs(at - now) < 0.5 || run > 0}
				onclick={() => goTo(now)}
			>
				{m.back_to_today}
			</button>
		</div>
	</div>
</div>

<svelte:window onpointermove={onPointerMove} onpointerup={onPointerUp} />

<style>
	.pull {
		position: absolute;
		inset: 0;
		overflow: hidden auto;
		overscroll-behavior: contain;
		scrollbar-width: none;
		cursor: grab;
	}
	.pull:active {
		cursor: grabbing;
	}
	.pull:focus-visible {
		outline-offset: -4px;
	}
	.stage {
		position: sticky;
		top: 0;
		overflow: hidden;
		background: var(--sky, var(--color-surface));
		user-select: none;
	}
	.head {
		position: absolute;
		z-index: 3;
		inset: 0 0 auto;
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding: 1rem var(--pad, 1.25rem) 0;
		color: var(--on-sky, var(--color-text));
	}
	h1 {
		font-size: clamp(2rem, 9.4cqi, 3.4rem);
		font-weight: 800;
		line-height: 0.98;
		margin: 0;
	}
	.head p {
		margin-top: 0.3rem;
		font-size: 1.0625rem;
		font-weight: 600;
		margin: 0.3rem 0 0;
	}
	.stop {
		position: absolute;
		top: 0;
		left: 0;
		display: flex;
		align-items: center;
		gap: 0.4rem;
		min-width: 44px;
		height: 48px;
		color: var(--paper, var(--color-text));
		will-change: transform;
		border: 0;
		background: none;
		padding: 0;
		cursor: pointer;
	}
	.stop.left {
		left: auto;
		right: 0;
		flex-direction: row-reverse;
		text-align: right;
	}
	.stop i {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--size, 40px);
		height: var(--size, 40px);
		color: var(--poster-ink);
		font-size: max(13px, calc(1.0625rem * var(--s, 1)));
		font-style: normal;
		font-weight: 800;
	}
	button.stop.water i {
		width: 40px;
		height: 40px;
		transform: translateX(calc((var(--size, 40px) - 40px) / 2)) scale(var(--scale, 1));
	}
	button.stop.water.left i {
		transform: translateX(calc((40px - var(--size, 40px)) / 2)) scale(var(--scale, 1));
	}
	.stop span {
		display: grid;
		padding: 0.1rem 0.6rem;
		border-radius: 14px;
		background: var(--g3, var(--color-surface-sunken));
		font-weight: 650;
		line-height: 1.2;
		white-space: nowrap;
	}
	button.stop.water span {
		transform: translateX(calc(var(--size, 40px) - 40px));
	}
	button.stop.water.left span {
		transform: translateX(calc(40px - var(--size, 40px)));
	}
	.stop.here span {
		margin-inline: 0.75rem;
		padding: 0.3rem 0.8rem;
	}
	.stop.here b {
		font-size: 1.25rem;
		line-height: 1.1;
	}
	/* The wheels stand on the road: the drawing is 184 high, of which 8 are below the ground. */
	.rider {
		--tall: 103px;
		position: absolute;
		z-index: 2;
		left: 0;
		top: 0;
		width: calc(var(--tall) * 0.652);
		height: var(--tall);
		margin: calc(var(--tall) * -0.9565) 0 0 calc(var(--tall) * -0.326);
		transform-origin: 50% 95.65%;
		pointer-events: none;
		will-change: transform;
	}
	.rider.wide {
		--tall: 134px;
	}
	.rider.water {
		--tall: 67.2px;
		z-index: 0;
		width: var(--tall);
		height: var(--tall);
		margin: calc(var(--tall) * -0.9167) 0 0 calc(var(--tall) * -0.5);
		transform-origin: 50% 91.67%;
	}
	.rider.water.wide {
		--tall: 87.36px;
	}
	.rider :global(svg) {
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.round {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border-radius: 50%;
		background: var(--paper, var(--color-surface));
		color: var(--ink, var(--color-text));
		border: 0;
		cursor: pointer;
	}
	.pill.back {
		position: absolute;
		z-index: 4;
		right: var(--pad, 1.25rem);
		top: 4.75rem;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0 1rem;
		border-radius: 99px;
		border: 0;
		background: var(--paper, var(--color-surface));
		color: var(--ink, var(--color-text));
		font-size: 0.9375rem;
		font-weight: 600;
		white-space: nowrap;
		box-shadow: 0 2px 10px var(--color-lift-soft);
		cursor: pointer;
	}
	.pill.back[hidden] {
		display: none;
	}
	/* Wide: the road leaves 27rem for the panel (plan section 3). */
	@container coach (min-width: 43.25rem) {
		.pull {
			right: 27rem;
		}
		.pill.back {
			top: 6rem;
		}
	}
</style>
