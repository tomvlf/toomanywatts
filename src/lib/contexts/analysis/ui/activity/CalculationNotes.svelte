<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDate, formatDateTime } from '$lib/shared-kernel/format';
	import { reserveFits } from '$lib/shared-kernel/load-math';
	import { formatPace } from '$lib/shared-kernel/units';
	import type { ActivityDetailDto, UsedThreshold } from '../../application/queries/activity-detail';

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
		powerTSS: 'power against FTP (fourth-power mean of 30-second averages)',
		rTSS: 'running speed against threshold pace, adjusted for grade',
		hrTSS: 'heart rate against threshold heart rate',
		none: 'none: nothing this activity measured had a threshold to compare with'
	};

	/** Where a threshold came from, in words. */
	function source(used: UsedThreshold) {
		if (used.value === null) return '';
		const estimated = used.estimated ? ', estimated from your rides' : '';
		if (used.effectiveFrom === null) return ` (typed for this session${estimated})`;
		return ` (Athlete history from ${formatDate(used.effectiveFrom, 'date', 'UTC')}${estimated})`;
	}
</script>

<div class="notes">
	{#if detail.notesError}
		<p role="alert">{detail.notesError}</p>
	{:else if notes}
		{#if notes.analysis}
			<p>
				{formatDateTime(notes.analysis.analyzedAt, 'weekdayDate')} · v{notes.analysis.version}
			</p>
			<dl>
				{#if !pace}
					<div>
						<dt>FTP</dt>
						<dd>{notes.ftp.value === null ? '--' : `${notes.ftp.value} W`}{source(notes.ftp)}</dd>
					</div>
				{:else}
					<div>
						<dt>Threshold pace</dt>
						<dd>{formatPace(notes.paceSeconds.value)}{source(notes.paceSeconds)}</dd>
					</div>
				{/if}
				<div>
					<dt>Threshold heart rate</dt>
					<dd>{notes.hr.value === null ? '--' : `${notes.hr.value} bpm`}{source(notes.hr)}</dd>
				</div>
				{#if range}
					<div>
						<dt>Resting and maximum heart rate</dt>
						<dd>{range.resting} and {range.max} bpm</dd>
					</div>
				{/if}
				{#if method}
					<div>
						<dt>Load method</dt>
						<dd>{method}: {methods[method] ?? 'unknown method'}</dd>
					</div>
				{/if}
			</dl>
			{#if notes.missingEntries}
				<p>Thresholds changed · reanalyzing</p>
			{/if}
		{:else}
			<p>Not analyzed yet.</p>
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
