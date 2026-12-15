<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Recording } from '../../analysis/application/dto';
	import { formatClock, formatMetres, formatPace, formatSpan } from '$lib/shared-kernel/units';
	import { getSport, sportId } from '$lib/shared-kernel/sports';
	import PerformanceChart from './PerformanceChart.svelte';
	/**
	 * `summary` shows the sport heading and headline numbers; the activity page leaves it off
	 * because its own stats strip already leads the page.
	 */
	let { record, summary = true }: { record: Recording; summary?: boolean } = $props();
	// Both detail and progress render saved results. The record's sport, not the last picker
	// selection, decides which fields are meaningful and which units apply to each effort.
	let found = $derived(getSport(sportId(record.sport)));
</script>

{#if found.ok}
	{@const sport = found.value}
	{@const data = record.performance}
	{@const pace = sport.unit === 'pace'}
	{@const curve = pace ? data?.paceCurve : data?.powerCurve}
	{#if summary}
		<h2>{sport.label}{record.simulated ? ' (simulated)' : ''}</h2>
		<dl class="training-stats">
			<div>
				<dt>Active time</dt>
				<dd>
					{formatClock(record.durationMinutes == null ? null : record.durationMinutes * 60)}
				</dd>
			</div>
			{#if sport.metrics.includes('load')}
				<div>
					<dt>Estimated load</dt>
					<dd>
						{record.tss == null ? '--' : `${Math.round(record.tss)} ${record.loadMethod ?? 'TSS'}`}
					</dd>
				</div>
			{/if}
			{#if sport.metrics.includes('decoupling')}
				<div>
					<dt>{pace ? 'Pa:HR' : 'Pw:HR'}</dt>
					<dd>{data?.decoupling == null ? '--' : `${data.decoupling.toFixed(1)}%`}</dd>
				</div>
			{/if}
			{#if sport.metrics.includes('eddington')}
				<div>
					<dt>Eddington</dt>
					<dd>{data?.eddington ?? '--'}</dd>
				</div>
			{/if}
		</dl>
		{#if data?.loadReason && sport.metrics.includes('load')}<p>{data.loadReason}</p>{/if}
	{/if}
	{#if sport.metrics.includes(pace ? 'paceCurve' : 'powerCurve')}
		<h2>{pace ? 'Pace curve' : 'Power curve'}</h2>
		{#if curve?.length}
			{#if curve.length > 1}
				{#key record.id}
					<PerformanceChart
						labels={[pace ? 'Seconds/km' : 'W']}
						data={[curve.map((p) => p.seconds), curve.map((p) => p.value)]}
					/>
				{/key}
			{/if}
			<dl class="training-stats">
				{#each curve as effort (effort.seconds)}
					<div>
						<dt>{formatSpan(effort.seconds)}</dt>
						<dd>{pace ? formatPace(effort.value) : `${Math.round(effort.value)} W`}</dd>
					</div>
				{/each}
			</dl>
		{:else}<p>--</p>{/if}
	{/if}
	{#if sport.metrics.includes('bestEfforts') && data?.distanceEfforts?.length}
		<h2>Best efforts by distance</h2>
		<dl class="training-stats">
			{#each data.distanceEfforts as effort (effort.metres)}
				<div>
					<dt>{formatMetres(effort.metres)}</dt>
					<dd>{formatClock(effort.seconds)}</dd>
				</div>
			{/each}
		</dl>
	{/if}
{:else}<p role="alert">{found.error}</p>{/if}
