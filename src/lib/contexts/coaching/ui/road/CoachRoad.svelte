<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { RoadOverview, RoadWeek } from '../../application/queries/coach-road';
	import { toRoadSeason, roadHeading } from '../../application/queries/coach-road';
	import type { CoachNote } from '../../application/queries/coach-note';
	import type { PosterId } from '../posters/poster';
	import { tone } from '../posters/poster';
	import type { GoalTemplate } from '../../application/dto';
	import RoadScene from './RoadScene.svelte';
	import TodayCard from './TodayCard.svelte';
	import CoachSheet from './CoachSheet.svelte';
	import WeekDetails from './WeekDetails.svelte';

	/**
	 * The Coach page: road and card or panel side by side, which sheet is open,
	 * the week under the bike.
	 */
	let {
		overview,
		art,
		goalTemplates = [],
		note = null,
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
		overview: RoadOverview;
		art: PosterId;
		goalTemplates?: readonly GoalTemplate[];
		note?: CoachNote | null;
		onStart?: () => void;
		onSeeRide?: () => void;
		onOpenWorkout?: () => void;
		onNewGoal?: () => void;
		onWeekChange?: (week: number) => void;
		onStopTap?: (week: number) => void;
		onPlan?: () => void;
		onFeel?: () => void;
		onWhy?: () => void;
	} = $props();

	const season = $derived(toRoadSeason(overview));
	const heading = $derived(roadHeading(overview.goal, overview.goal.date));

	// The week under the bike, for the side panel and popup.
	let shownWeek = $state<number | null>(null);
	let sheetOpen = $state(false);
	let sheetTitle = $state('');

	// Set when the bike moves to a new week.
	$effect(() => {
		if (overview.current !== null && shownWeek === null) {
			shownWeek = overview.current;
		}
	});

	const currentRoadWeek = $derived(
		shownWeek !== null && shownWeek < overview.weeks.length ? overview.weeks[shownWeek] : null
	);

	function onRoadWeekChange(week: number) {
		shownWeek = week;
		onWeekChange?.(week);
	}

	function onStopTapHandler(week: number) {
		shownWeek = week;
		onStopTap?.(week);
		// On narrow, open the popup for that week.
		if (typeof innerWidth !== 'undefined' && innerWidth < 900) {
			openSheet(week);
		}
	}

	function openSheet(weekIndex: number) {
		shownWeek = weekIndex;
		sheetTitle = weekIndex >= overview.weeks.length ? overview.goal.name : `Week ${weekIndex + 1}`;
		sheetOpen = true;
	}

	function closeSheet() {
		sheetOpen = false;
	}

	// Set CSS custom properties for the poster colors.
	const sky = $derived(`var(--poster-${tone(art, 'sky')})`);
	const onSky = $derived(`var(--poster-${tone(art, 'ink')})`);
	const g1 = $derived(`var(--poster-${tone(art, 'ground-1')})`);
	const g2 = $derived(`var(--poster-${tone(art, 'ground-2')})`);
	const g3 = $derived(`var(--poster-${tone(art, 'ground-3')})`);
	const paper = $derived('var(--poster-paper)');
	const ink = $derived('var(--poster-ink)');
</script>

<div
	class="coach"
	style:--sky={sky}
	style:--on-sky={onSky}
	style:--g1={g1}
	style:--g2={g2}
	style:--g3={g3}
	style:--paper={paper}
	style:--ink={ink}
>
	<RoadScene
		{art}
		{season}
		goalName={overview.goal.name}
		goalLabel={overview.goal.date}
		goalDays={overview.daysToGoal}
		weeks={overview.weeks}
		currentWeek={overview.current}
		onWeekChange={onRoadWeekChange}
		onStopTap={onStopTapHandler}
	/>
	<div class="panel">
		<TodayCard
			card={overview.card}
			{note}
			{onStart}
			{onSeeRide}
			{onOpenWorkout}
			{onNewGoal}
		/>
		<aside class="side" aria-label="The week under the bike">
			<WeekDetails
				week={currentRoadWeek}
				isGoal={shownWeek !== null && shownWeek >= overview.weeks.length}
				goalName={overview.goal.name}
				goalLabel={overview.goal.date}
				facts={overview.facts}
				onturn={(by) => {
					const next = Math.max(0, Math.min(overview.weeks.length, (shownWeek ?? 0) + by));
					shownWeek = next;
					onWeekChange?.(next);
				}}
				onfeel={onFeel}
				onwhy={onWhy}
			/>
		</aside>
	</div>
</div>

<CoachSheet bind:open={sheetOpen} title={sheetTitle} onclose={closeSheet}>
	<WeekDetails
		week={currentRoadWeek}
		isGoal={shownWeek !== null && shownWeek >= overview.weeks.length}
		goalName={overview.goal.name}
		goalLabel={overview.goal.date}
		facts={overview.facts}
		onturn={(by) => {
			const next = Math.max(0, Math.min(overview.weeks.length, (shownWeek ?? 0) + by));
			shownWeek = next;
			sheetTitle = next >= overview.weeks.length ? overview.goal.name : `Week ${next + 1}`;
			onWeekChange?.(next);
		}}
		onfeel={onFeel}
		onwhy={onWhy}
	/>
</CoachSheet>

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
		inset: auto 0.75rem 0.75rem;
	}
	.side {
		display: none;
	}
	@media (min-width: 900px) {
		.panel {
			inset: 0 0 0 auto;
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
