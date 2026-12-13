<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { WorkoutProfileDto } from '../application/queries/workout-profile';
	import { actualLineColor, targetLineColor, zoneFill, zoneLabels } from './viz/palette';
	import { PROFILE_POINT_CAP, targetSeries } from './viz/profile-chart';
	import type { ActualSeries, ChartVisibility } from './viz/chart-config';
	import WorkoutProfileCanvas from './WorkoutProfileCanvas.svelte';

	/**
	 * Stepped target profile on a dependency-free canvas: translucent zone bands behind the line,
	 * sloped fills for ramps, a hover readout with time, target and zone, and an optional
	 * measured overlay for the ride page. Points are LTTB-capped so long workouts stay under
	 * the ride budget. The canvas is keyed on the profile and the legend toggles, so each
	 * change rebuilds it once instead of streaming updates into a live chart.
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
	const capped = $derived(targetSeries(profile).capped);
	const visibility = $derived<ChartVisibility>({ target: showTarget, actual: showActual });
</script>

{#key [profile, showTarget, showActual]}
	<WorkoutProfileCanvas {profile} {actual} {visibility} {label} {height} />
{/key}
<div class="legend">
	<button type="button" aria-pressed={showTarget} onclick={() => (showTarget = !showTarget)}>
		<span class="chip" style="background: {targetLineColor}"></span>Target
	</button>
	{#if actual}
		<button type="button" aria-pressed={showActual} onclick={() => (showActual = !showActual)}>
			<span class="chip" style="background: {actualLineColor}"></span>Actual
		</button>
	{/if}
</div>
{#if profile.bands.length}
	<p class="zones">
		{#each zoneLabels as [zone, text] (zone)}
			<span><span class="chip" style="background: {zoneFill(zone)}"></span>{text}</span>
		{/each}
	</p>
{/if}
{#if capped}<p class="capped">
		Long workout: the line is thinned to {PROFILE_POINT_CAP} points.
	</p>{/if}

<style>
	.legend {
		display: flex;
		gap: 0.75rem;
		margin: 0.25rem 0;
	}
	button {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-height: 2.75rem;
		padding: 0 0.6rem;
		border: 1px solid #cad6e6;
		border-radius: 4px;
		background: white;
		font: inherit;
	}
	button[aria-pressed='false'] {
		opacity: 0.55;
	}
	button:focus-visible {
		outline: 3px solid #154fbf;
		outline-offset: 1px;
	}
	.chip {
		display: inline-block;
		width: 0.8em;
		height: 0.8em;
		border: 1px solid #435977;
	}
	.zones {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 0.9rem;
		margin: 0.25rem 0;
		font-size: 0.85rem;
		color: #435977;
	}
	.capped {
		font-size: 0.85rem;
		color: #435977;
	}
</style>
