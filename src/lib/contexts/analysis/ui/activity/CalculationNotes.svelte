<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDate, formatDateTime } from '$lib/shared-kernel/format';
	import { reserveFits } from '$lib/shared-kernel/load-math';
	import { formatPace } from '$lib/shared-kernel/units';
	import type { ActivityDetailDto, UsedThreshold } from '../../application/queries/activity-detail';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/**
	 * What the stored numbers rest on, behind "How this is calculated" (DESIGN.md rules 2 and 7):
	 * when the analysis ran, which thresholds it used and where they came from, and the load
	 * method. It explains; it never recalculates or changes anything.
	 */
	let { detail }: { detail: ActivityDetailDto } = $props();

	/** What the numbers rest on. */
	const notes = $derived(detail.notes);
	/** Whether this sport is measured by pace. */
	const pace = $derived(detail.sport?.unit === 'pace');
	/** The way the training load was calculated. */
	const method = $derived(
		detail.recording.loadMethod ?? detail.recording.performance?.loadMethod ?? null
	);
	/** Resting and maximum heart rate, when this score used them. */
	const range = $derived.by(() => {
		const offered = notes?.analysis?.heartRange;
		const threshold = notes?.hr.value;
		return method === 'hrTSS' && offered && threshold && reserveFits(threshold, offered)
			? offered
			: null;
	});
	/** Each way of calculating in words. */
	const methods: Record<string, string> = {
		powerTSS: m.method_power_tss,
		rTSS: m.method_r_tss,
		sTSS: m.method_s_tss,
		hrTSS: m.method_hr_tss,
		none: m.method_none
	};

	/** Where a threshold came from, in words. */
	function source(used: UsedThreshold) {
		if (used.value === null) return '';
		const estimated = used.estimated ? m.estimated_from_rides : '';
		if (used.effectiveFrom === null) return m.source_typed(estimated);
		return m.source_history(formatDate(used.effectiveFrom, 'date', 'UTC'), estimated);
	}
</script>

<div class="notes">
	{#if detail.notesError}
		<p role="alert">{phrase(detail.notesError)}</p>
	{:else if notes}
		{#if notes.analysis}
			<p>
				{formatDateTime(notes.analysis.analyzedAt, 'weekdayDate')} · v{notes.analysis.version}
			</p>
			<dl>
				{#if !pace}
					<div>
						<dt>{m.ftp}</dt>
						<dd>{notes.ftp.value === null ? '--' : `${notes.ftp.value} W`}{source(notes.ftp)}</dd>
					</div>
				{:else}
					<div>
						<dt>{m.threshold_pace}</dt>
						<dd>
							{formatPace(notes.paceSeconds.value, detail.sport?.paceMetres)}{source(
								notes.paceSeconds
							)}
						</dd>
					</div>
				{/if}
				<div>
					<dt>{m.threshold_heart_rate}</dt>
					<dd>{notes.hr.value === null ? '--' : `${notes.hr.value} bpm`}{source(notes.hr)}</dd>
				</div>
				{#if range}
					<div>
						<dt>{m.resting_max_hr}</dt>
						<dd>{m.resting_and_max(range.resting, range.max)}</dd>
					</div>
				{/if}
				{#if method}
					<div>
						<dt>{m.load_method}</dt>
						<dd>{method}: {methods[method] ?? m.unknown_method}</dd>
					</div>
				{/if}
			</dl>
			{#if notes.missingEntries}
				<p>{m.thresholds_changed_reanalyzing}</p>
			{/if}
		{:else}
			<p>{m.not_analyzed_yet}</p>
		{/if}
	{/if}
</div>

<style>
	dl {
		display: grid;
		gap: 0.4rem;
	}
	dl div {
		display: flex;
		flex-wrap: wrap;
		gap: 0 0.6rem;
	}
	dt {
		font-weight: 650;
	}
	dd {
		margin: 0;
	}
	p {
		max-width: 62ch;
	}
</style>
