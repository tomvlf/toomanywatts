<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { RoadOverview, RoadWeek } from '../../application/queries/coach-road';
	import { toRoadSeason, roadHeading } from '../../application/queries/coach-road';
	import type { CoachNote } from '../../application/queries/coach-note';
	import type { PosterId } from '../posters/poster';
	import { posterFor, posterGoals, tone } from '../posters/poster';
	import type { GoalTemplate } from '../../application/dto';
	import RoadScene from './RoadScene.svelte';
	import TodayCard from './TodayCard.svelte';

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
		onStopTap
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
	} = $props();

	const season = $derived(toRoadSeason(overview));
	const heading = $derived(roadHeading(overview.goal, overview.goal.date));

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
		{onWeekChange}
		{onStopTap}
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
	</div>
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
		inset: auto 0.75rem 0.75rem;
	}
	@media (min-width: 900px) {
		.panel {
			inset: 0 0 0 auto;
			width: 27rem;
			padding: 1.75rem;
			overflow-y: auto;
			background: var(--color-surface);
		}
	}
</style>
