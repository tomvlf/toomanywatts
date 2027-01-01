<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDate, hours } from '$lib/shared-kernel/format';
	import type { EffortBlock } from '$lib/shared-kernel/effort';
	import type { RoadOverview } from '../../application/queries/coach-road';
	import { toRoadSeason } from '../../application/queries/coach-road';
	import type { CoachNote } from '../../application/queries/coach-note';
	import type { PosterId } from '../posters/poster';
	import { tone } from '../posters/poster';
	import type { CombinedFormDto } from '$lib/contexts/analysis/application/queries/progress';
	import { POINTS } from '../posters/ridge';
	import RoadScene from './RoadScene.svelte';
	import TodayCard from './TodayCard.svelte';
	import Sheet from '$lib/ui/Sheet.svelte';
	import WeekDetails from './WeekDetails.svelte';
	import { messages } from '../messages';

	/**
	 * The Coach page: road and card or panel side by side, which sheet is open,
	 * the week under the bike.
	 */
	let {
		overview,
		art,
		note = null,
		who = 'man',
		form = null,
		readWorkout,
		onStart,
		onSeeRide,
		onOpenWorkout,
		onNewGoal,
		onWeekChange,
		onStopTap,
		onPlan,
		onFeel,
		onWhy
	}: {
		/** Everything the page shows about the plan. */
		overview: RoadOverview;
		/** The poster of the goal. */
		art: PosterId;
		/** What the coach says about today. */
		note?: CoachNote | null;
		/** Man or woman, as chosen on the Athlete page. */
		who?: 'man' | 'woman';
		/** Fitness, fatigue and form; null when unknown. */
		form?: CombinedFormDto | null;
		/** Reads the name and the shape of a workout. */
		readWorkout?: (id: string) => Promise<{
			title: string | null;
			blocks: readonly EffortBlock[] | null;
		}>;
		/** Called to start today's session. */
		onStart?: () => void;
		/** Called to open today's ride. */
		onSeeRide?: () => void;
		/** Called to open today's workout. */
		onOpenWorkout?: () => void;
		/** Called to choose a new goal. */
		onNewGoal?: () => void;
		/** Called when the bike comes to another week. */
		onWeekChange?: (week: number) => void;
		/** Called when a week on the road is tapped. */
		onStopTap?: (week: number) => void;
		/** Called to open the plan. */
		onPlan?: () => void;
		/** Called to tell how the athlete feels. */
		onFeel?: () => void;
		/** Called to ask why the coach chose this. */
		onWhy?: () => void;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** The season in the form the road needs. */
	const season = $derived(toRoadSeason(overview));

	// The week under the bike, for the side panel and popup.
	let shownWeek = $state<number | null>(null);
	/** Whether the week is open over the page. */
	let sheetOpen = $state(false);
	/** The title above that week. */
	let sheetTitle = $state('');
	/** The road on the page. */
	let scene: RoadScene | undefined = $state();
	/** The width of the page, in pixels. */
	let coachWidth = $state(0);
	/** The height of today's card, in pixels. */
	let cardHeight = $state(0);
	// The breakpoint follows the page's own width (plan section 3), not the window's.
	const wide = $derived(coachWidth >= 692);
	// On a phone app notices take height too: the heading always keeps room above the card,
	// and the page scrolls instead (base.css, main.bleed).
	const narrow = $derived(coachWidth > 0 && !wide);

	// Set when the bike moves to a new week.
	$effect(() => {
		if (overview.current !== null && shownWeek === null) {
			shownWeek = overview.current;
		}
	});

	/** The week under the bike; null at the goal. */
	const currentRoadWeek = $derived(
		shownWeek !== null && shownWeek < overview.weeks.length ? overview.weeks[shownWeek] : null
	);

	// The rider's point on the small season hill.
	const hillMe = $derived(
		Math.max(
			0,
			Math.min(POINTS - 1, Math.round((season.now / (overview.weeks.length + 1)) * (POINTS - 1)))
		)
	);

	/** Remembers the week the bike came to. */
	function onRoadWeekChange(week: number) {
		shownWeek = week;
		onWeekChange?.(week);
	}

	/** Opens the week that was tapped. */
	function onStopTapHandler(week: number) {
		shownWeek = week;
		onStopTap?.(week);
		// On narrow, open the popup for that week.
		if (narrow) {
			openSheet(week);
		}
	}

	/** Opens a week over the page. */
	function openSheet(weekIndex: number) {
		shownWeek = weekIndex;
		sheetTitle = weekIndex >= overview.weeks.length ? overview.goal.name : m.week_n(weekIndex + 1);
		sheetOpen = true;
	}

	/** What the card's last button opens: "Your week", "Week 9, 6 h 10" or "Your season". */
	const weekButton = $derived.by(() => {
		if (!narrow || shownWeek === null) return null;
		if (!currentRoadWeek) return m.your_season;
		const { n, current, minutes, done } = currentRoadWeek;
		if (current) return m.your_week;
		const past = overview.current !== null && shownWeek < overview.current;
		return m.week_with_hours(n, hours(past ? done : minutes));
	});

	/** Closes the week. */
	function closeSheet() {
		sheetOpen = false;
	}

	/** Focus the road's heading; the route calls it after a new plan is saved. */
	export function focusHeading() {
		scene?.focusHeading();
	}

	// Set CSS custom properties for the poster colors.
	const sky = $derived(`var(--poster-${tone(art, 'sky')})`);
	/** The color of words on the sky. */
	const onSky = $derived(`var(--poster-${tone(art, 'ink')})`);
	/** The color of the far ground. */
	const g1 = $derived(`var(--poster-${tone(art, 'ground-1')})`);
	/** The color of the middle ground. */
	const g2 = $derived(`var(--poster-${tone(art, 'ground-2')})`);
	/** The color of the near ground. */
	const g3 = $derived(`var(--poster-${tone(art, 'ground-3')})`);
	/** The color of paper. */
	const paper = $derived('var(--poster-paper)');
	/** The color of ink. */
	const ink = $derived('var(--poster-ink)');
</script>

<div
	class="coach"
	bind:clientWidth={coachWidth}
	style:min-height={narrow ? `calc(${cardHeight}px + 5.75rem)` : undefined}
	style:--sky={sky}
	style:--on-sky={onSky}
	style:--g1={g1}
	style:--g2={g2}
	style:--g3={g3}
	style:--paper={paper}
	style:--ink={ink}
>
	<RoadScene
		bind:this={scene}
		{art}
		{season}
		goalName={overview.goal.name}
		goalLabel={formatDate(overview.goal.date)}
		goalDays={overview.daysToGoal}
		weeks={overview.weeks}
		currentWeek={overview.current}
		sport={overview.sport}
		{who}
		rideToken={overview.planId}
		{cardHeight}
		{wide}
		onWeekChange={onRoadWeekChange}
		onStopTap={onStopTapHandler}
		{onPlan}
	/>
	<div class="panel">
		<div bind:clientHeight={cardHeight}>
			<TodayCard
				card={overview.card}
				sport={overview.sport}
				{note}
				week={weekButton}
				onWeek={() => openSheet(shownWeek ?? 0)}
				{onStart}
				{onSeeRide}
				{onOpenWorkout}
				{onNewGoal}
			/>
		</div>
		<aside class="side" aria-label={m.week_under_bike}>
			<WeekDetails
				week={currentRoadWeek}
				isGoal={shownWeek !== null && shownWeek >= overview.weeks.length}
				goalName={overview.goal.name}
				goalLabel={formatDate(overview.goal.date)}
				facts={overview.facts}
				{art}
				sport={overview.sport}
				{who}
				weeks={overview.weeks}
				current={overview.current}
				me={hillMe}
				{form}
				{readWorkout}
				onturn={(by) => {
					const next = Math.max(0, Math.min(overview.weeks.length, (shownWeek ?? 0) + by));
					shownWeek = next;
					scene?.goToWeek(next);
					onWeekChange?.(next);
				}}
				onfeel={onFeel}
				onwhy={onWhy}
			/>
		</aside>
	</div>

	<Sheet bind:open={sheetOpen} title={sheetTitle} pull onclose={closeSheet}>
		<WeekDetails
			week={currentRoadWeek}
			isGoal={shownWeek !== null && shownWeek >= overview.weeks.length}
			goalName={overview.goal.name}
			goalLabel={formatDate(overview.goal.date)}
			facts={overview.facts}
			{art}
			sport={overview.sport}
			{who}
			weeks={overview.weeks}
			current={overview.current}
			me={hillMe}
			{form}
			{readWorkout}
			onturn={(by) => {
				const next = Math.max(0, Math.min(overview.weeks.length, (shownWeek ?? 0) + by));
				shownWeek = next;
				sheetTitle = next >= overview.weeks.length ? overview.goal.name : m.week_n(next + 1);
				scene?.goToWeek(next);
				onWeekChange?.(next);
			}}
			onfeel={onFeel}
			onwhy={onWhy}
		/>
	</Sheet>
</div>

<style>
	.coach {
		position: relative;
		flex: 1;
		min-height: 0;
		margin-inline: 0;
		overflow: hidden;
		background: var(--g3);
		container: coach / inline-size;
		line-height: 1.4;
	}
	.panel {
		position: absolute;
		z-index: 5;
		inset: auto 0.25rem 0.25rem;
	}
	.side {
		display: none;
	}
	@container coach (min-width: 43.25rem) {
		.panel {
			inset: 0 0 0 auto;
			box-sizing: border-box;
			width: 27rem;
			padding: 1.75rem;
			overflow-y: auto;
			background: var(--color-surface);
		}
		.side {
			display: block;
			margin-top: 1.5rem;
			padding-top: 1.25rem;
			border-top: 1px solid var(--color-border);
		}
	}
</style>
