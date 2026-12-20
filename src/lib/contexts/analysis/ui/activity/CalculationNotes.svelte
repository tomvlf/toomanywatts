<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatPace } from '$lib/shared-kernel/units';
	import type { ActivityDetailDto, UsedThreshold } from '../../application/queries/activity-detail';
	import { formatDay, formatWhen } from './when';

	/**
	 * What the stored numbers rest on, one disclosure level down (DESIGN.md rules 2 and 7):
	 * when the analysis ran, which thresholds it used and where they came from, and the load
	 * method. It explains; it never recalculates or changes anything.
	 */
	let { detail }: { detail: ActivityDetailDto } = $props();

	const notes = $derived(detail.notes);
	const pace = $derived(detail.sport?.unit === 'pace');
	const method = $derived(
		detail.recording.loadMethod ?? detail.recording.performance?.loadMethod ?? null
	);
	const methods: Record<string, string> = {
		powerTSS: 'power against FTP (fourth-power mean of 30-second averages)',
		rTSS: 'running speed against threshold pace, adjusted for grade',
		hrTSS: 'heart rate against threshold heart rate',
		none: 'none: nothing this activity measured had a threshold to compare with'
	};

	function source(used: UsedThreshold) {
		if (used.value === null) return '';
		const estimated = used.estimated ? ', estimated from your rides' : '';
		if (used.effectiveFrom === null) return ` (typed for this session${estimated})`;
		return ` (Athlete history from ${formatDay(used.effectiveFrom, undefined, 'UTC')}${estimated})`;
	}
</script>

<details class="notes">
	<summary>Details</summary>
	{#if detail.notesError}
		<p role="alert">{detail.notesError}</p>
	{:else if notes}
		{#if notes.analysis}
			<p>
				{formatWhen(notes.analysis.analyzedAt)} · v{notes.analysis.version}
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
</details>

<style>
	.notes {
		margin-block: 1.5rem;
	}
	summary {
		/* Keep display: list-item so the open/closed marker stays visible. */
		padding-block: 0.6rem;
		cursor: pointer;
		font-weight: 650;
		color: var(--action);
	}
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
