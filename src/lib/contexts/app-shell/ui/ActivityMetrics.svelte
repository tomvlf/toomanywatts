<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatNumber } from '$lib/shared-kernel/format';
	import type { Recording } from '../../analysis/application/dto';
	import { formatClock, formatMetres, formatPace, formatSpan } from '$lib/shared-kernel/units';
	import { getSport, sportId, sportName } from '$lib/shared-kernel/sports';
	import { messages } from './messages';
	import PerformanceChart from './PerformanceChart.svelte';
	/**
	 * `summary` shows the sport heading and headline numbers; the activity page leaves it off
	 * because its own stats strip already leads the page.
	 */
	let { record, summary = true }: { record: Recording; summary?: boolean } = $props();
	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();
	// Both detail and progress render saved results. The record's sport, not the last picker
	// selection, decides which fields are meaningful and which units apply to each effort.
	let found = $derived(getSport(sportId(record.sport)));
</script>

{#if found.ok}
	{const sport = $derived(found.value)}
	{const data = $derived(record.performance)}
	{const pace = $derived(sport.unit === 'pace')}
	{const metres = $derived(sport.paceMetres ?? 1000)}
	{const curve = $derived(pace ? data?.paceCurve : data?.powerCurve)}
	{#if summary}
		<h2>
			{record.simulated
				? m.metrics_simulated(sportName(sport.id, sport.label))
				: sportName(sport.id, sport.label)}
		</h2>
		<dl class="training-stats">
			<div>
				<dt>{m.metrics_active_time}</dt>
				<dd>
					{formatClock(record.durationMinutes == null ? null : record.durationMinutes * 60)}
				</dd>
			</div>
			{#if sport.metrics.includes('load')}
				<div>
					<dt>{m.metrics_estimated_load}</dt>
					<dd>
						{record.tss == null ? '--' : `${Math.round(record.tss)} ${record.loadMethod ?? 'TSS'}`}
					</dd>
				</div>
			{/if}
			{#if sport.metrics.includes('decoupling')}
				<div>
					<dt>{pace ? 'Pa:HR' : 'Pw:HR'}</dt>
					<dd>{data?.decoupling == null ? '--' : `${formatNumber(data.decoupling, 1, true)}%`}</dd>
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
		<h2>{pace ? m.metrics_pace_curve : m.metrics_power_curve}</h2>
		{#if curve?.length}
			{#if curve.length > 1}
				{#key record.id}
					<PerformanceChart
						labels={[pace ? `Seconds/${metres === 1000 ? 'km' : `${metres} m`}` : 'W']}
						data={[
							curve.map((p) => p.seconds),
							curve.map((p) => (pace ? (p.value * metres) / 1000 : p.value))
						]}
					/>
				{/key}
			{/if}
			<dl class="training-stats">
				{#each curve as effort (effort.seconds)}
					<div>
						<dt>{formatSpan(effort.seconds)}</dt>
						<dd>{pace ? formatPace(effort.value, metres) : `${Math.round(effort.value)} W`}</dd>
					</div>
				{/each}
			</dl>
		{:else}<p>--</p>{/if}
	{/if}
	{#if sport.metrics.includes('bestEfforts') && data?.distanceEfforts?.length}
		<h2>{m.metrics_best_efforts}</h2>
		<dl class="training-stats">
			{#each data.distanceEfforts as effort (effort.metres)}
				<div>
					<dt>{formatMetres(effort.metres)}</dt>
					<dd>{formatClock(effort.seconds)}</dd>
				</div>
			{/each}
		</dl>
	{/if}
{:else}<p role="alert">{phrase(found.error)}</p>{/if}
