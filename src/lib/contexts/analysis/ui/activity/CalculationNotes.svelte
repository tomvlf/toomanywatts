<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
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
	<summary>How this was calculated</summary>
	{#if detail.notesError}
		<p role="alert">{detail.notesError}</p>
	{:else if notes}
		{#if notes.analysis}
			<p>
				Analyzed on this device on {formatWhen(notes.analysis.analyzedAt)} (analysis version {notes
					.analysis.version}).
				{#if notes.analysis.thresholdSource === 'session'}
					Thresholds were typed on the start form of this session.
				{:else if notes.analysis.thresholdSource === 'history'}
					Thresholds come from your Athlete history in effect on this date.
				{:else}
					No threshold was in effect on this date, so values that need one show --.
				{/if}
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
				<p>
					{notes.missingEntries}
					{notes.missingEntries === 1 ? 'history entry' : 'history entries'} used then
					{notes.missingEntries === 1 ? 'has' : 'have'} since been removed; it is analyzed again with
					the current history.
				</p>
			{/if}
		{:else}
			<p>Not analyzed yet. The background analysis reads it when the app is idle.</p>
		{/if}
		<p class="muted">
			Load is a local estimate of 100 points per hour at threshold, not a vendor score. Change
			thresholds on the <a href={resolve('/athlete')}>Athlete page</a>; recalculate everything in
			<a href={resolve('/settings')}>Settings</a>.
		</p>
	{/if}
</details>

<style>
	.notes {
		margin-block: 1.5rem;
	}
	summary {
		display: flex;
		align-items: center;
		min-height: 44px;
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
	.muted {
		color: var(--color-muted);
	}
</style>
