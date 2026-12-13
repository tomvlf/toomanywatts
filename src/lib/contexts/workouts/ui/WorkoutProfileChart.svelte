<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { WorkoutProfileDto } from '../application/queries/workout-profile';
	import type { ActualSeries, ChartVisibility } from './viz/chart-config';
	import WorkoutProfileCanvas from './WorkoutProfileCanvas.svelte';

	/**
	 * Reference-style target profile on a dependency-free canvas: zone-colored interval bars
	 * keep duration on the x-axis and target intensity on the y-axis, with small white gaps
	 * and rounded top corners. The canvas stays capped and rebuilds once on prop changes.
	 */
	let {
		profile,
		actual = null,
		label = 'Prescribed target profile',
		height = 260
	}: {
		profile: WorkoutProfileDto;
		actual?: ActualSeries | null;
		label?: string;
		height?: number;
	} = $props();

	let showTarget = $state(true);
	let showActual = $state(true);
	const visibility = $derived<ChartVisibility>({ target: showTarget, actual: showActual });
</script>

{#key [profile, showTarget, showActual]}
	<WorkoutProfileCanvas {profile} {actual} {visibility} {label} {height} />
{/key}
