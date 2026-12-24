<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The Athlete page's second level (docs/prototypes/athlete/9-the-bottle.html): rows for the
	// sport's thresholds, its zones and the athlete's weight, each opening a sheet. On wide
	// screens the zones also stand inline under the rows. Shows what the page read; every
	// write happens in the sheets.
	import { onMount } from 'svelte';
	import { getSport, type SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import type { Result } from '$lib/shared-kernel/types';
	import type { SportZones, ThresholdOverview } from '../../application/dto';
	import ZonesView, { type ZoneKind } from './ZonesView.svelte';

	let {
		sport,
		overview,
		zones,
		weight,
		onField,
		onZones
	}: {
		sport: SportId;
		/** Null while the page still reads them, like the next two. */
		overview: Result<ThresholdOverview> | null;
		zones: Result<SportZones> | null;
		weight: Result<number | null> | null;
		/** Open the sheet for one field: the main threshold, heart rate or weight. */
		onField: (field: 'main' | 'hr' | 'kg') => void;
		onZones: () => void;
	} = $props();

	const descriptor = $derived(getSport(sport));
	const pace = $derived(descriptor.ok && descriptor.value.unit === 'pace');
	const usesHr = $derived(descriptor.ok && descriptor.value.outdoorSensors.includes('hr'));

	const view = $derived(overview?.ok ? overview.value : null);
	/** `--` says a value is missing; until the read is done nothing is known to be missing. */
	const missing = $derived(overview ? '--' : '');
	const showMain = (value: number) => (pace ? formatPace(value) : `${value} W`);
	const showHr = (value: number) => `${value} bpm`;

	/** A suggestion worth reviewing marks the row; it only ever fills the sheet's form. */
	const mainMark = $derived(
		view?.suggestion && view.suggestion.comparison !== 'similar'
			? `${showMain(view.suggestion.value)}?`
			: null
	);
	const hrMark = $derived(
		view?.hrSuggestion && view.hrSuggestion.comparison !== 'similar'
			? `${showHr(view.hrSuggestion.value)}?`
			: null
	);
	const kg = $derived(weight?.ok ? weight.value : null);

	/* ---- the zones inline on wide screens ---- */
	let kind = $state<ZoneKind>();
	let wide = $state(false);
	onMount(() => {
		const mq = matchMedia('(min-width: 900px)');
		const onChange = () => (wide = mq.matches);
		mq.addEventListener('change', onChange);
		onChange();
		return () => mq.removeEventListener('change', onChange);
	});
</script>

{#snippet icon(d: string, width = 2.2)}
	<svg
		viewBox="0 0 24 24"
		width="22"
		height="22"
		fill="none"
		stroke="currentColor"
		stroke-width={width}
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path {d} />
	</svg>
{/snippet}

<section class="panel" aria-label="Training thresholds">
	{#if overview && !overview.ok}
		<p role="alert">{overview.error}</p>
	{:else}
		<ul class="rows">
			<li>
				<button type="button" class="row" onclick={() => onField('main')}>
					{@render icon('M13 3 5 14h6l-1 7 8-11h-6z')}
					<span>{pace ? 'Threshold pace' : 'FTP'}</span>
					{#if mainMark}<mark>{mainMark}</mark>{/if}
					<b>{view?.primary ? showMain(view.primary.value) : missing}</b>
					{@render icon('m9 5 7 7-7 7', 2.5)}
				</button>
			</li>
			{#if usesHr}
				<li>
					<button type="button" class="row" onclick={() => onField('hr')}>
						{@render icon(
							'M12 20C5 15.5 3.5 12 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 3-1.5 6.5-8.5 11z'
						)}
						<span>Threshold heart rate</span>
						{#if hrMark}<mark>{hrMark}</mark>{/if}
						<b>{view?.hr ? showHr(view.hr.value) : missing}</b>
						{@render icon('m9 5 7 7-7 7', 2.5)}
					</button>
				</li>
			{/if}
			<li>
				<button type="button" class="row" onclick={onZones}>
					{@render icon('M5 19V9M12 19V5M19 19v-7', 3)}
					<span>Zones</span>
					<span class="strip" aria-hidden="true">
						{#each [1, 2, 3, 4, 5, 6, 7] as z (z)}<i style:background="var(--color-zone-{z})"
							></i>{/each}
					</span>
					{@render icon('m9 5 7 7-7 7', 2.5)}
				</button>
			</li>
			<li>
				<button type="button" class="row" onclick={() => onField('kg')}>
					{@render icon('M5 5h14l1.5 14h-17zM12 9v4M8.5 9.5a5 5 0 0 1 7 0', 2)}
					<span>Weight</span>
					<b>{kg === null ? missing : `${kg.toFixed(1)} kg`}</b>
					{@render icon('m9 5 7 7-7 7', 2.5)}
				</button>
			</li>
		</ul>
		{#if wide && zones?.ok}
			<section class="inline-zones" aria-label="Training zones">
				<ZonesView {sport} zones={zones.value} bind:kind />
			</section>
		{:else if wide && zones && !zones.ok}
			<p role="alert">{zones.error}</p>
		{/if}
	{/if}
</section>

<style>
	.panel {
		padding: 0.25rem 1.25rem 1rem;
		background: var(--color-bg);
		color: var(--color-text);
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 0.8rem;
		width: 100%;
		min-height: 60px;
		padding: 0;
		border: 0;
		border-top: 1px solid var(--color-border);
		border-radius: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.rows li:first-child .row {
		border-top: 0;
	}
	.row:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: -3px;
	}
	.row > span:not(.strip) {
		flex: 1;
		font-weight: 550;
	}
	.row b {
		font-size: 1.1875rem;
		font-weight: 700;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.row mark {
		padding: 0.15rem 0.6rem;
		border-radius: 99px;
		background: var(--color-warn-soft);
		color: var(--color-warn-text);
		font-weight: 650;
		font-variant-numeric: tabular-nums;
	}
	.row > :global(svg) {
		flex: none;
	}
	.row > :global(svg:last-child) {
		margin-inline: -6px -4px;
		color: var(--color-muted);
	}
	.strip {
		flex: none;
		display: flex;
		gap: 2px;
		width: 116px;
		height: 14px;
	}
	.strip i {
		flex: 1;
		border-radius: 3px;
	}
	.inline-zones {
		margin-top: 1.5rem;
		padding-top: 1.25rem;
		border-top: 1px solid var(--color-border);
	}
	@media (min-width: 900px) {
		.panel {
			padding: 1.5rem;
			overflow-y: auto;
			border-left: 1px solid var(--color-border);
		}
	}
</style>
