<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { Result } from '$lib/shared-kernel/types';
	import { getSport, type SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import { bus } from '$lib/composition';
	import type { ThresholdFact, ThresholdOverview, ThresholdSuggestion } from '../application/dto';

	/**
	 * The Athlete stats strip: the thresholds in effect today, their age and origin, the
	 * change over 90 days, and what recent efforts support. A suggestion is only ever
	 * handed to the form through `use`; this component never saves anything.
	 */
	let {
		sport,
		overview,
		use
	}: {
		sport: SportId;
		overview: (sport: SportId) => Promise<Result<ThresholdOverview>>;
		/** Put a suggestion in the thresholds form for the athlete to review and save. */
		use: (suggestion: ThresholdSuggestion, field: 'primary' | 'hr') => void;
	} = $props();

	let result = $state.raw<Result<ThresholdOverview> | null>(null);
	const label = $derived.by(() => {
		const found = getSport(sport);
		return found.ok ? found.value.label : sport;
	});

	async function load(id: SportId) {
		const next = await overview(id);
		if (id === sport) result = next;
	}

	$effect(() => {
		const id = sport;
		result = null;
		void load(id);
	});

	onMount(() =>
		bus.on('ThresholdsChanged', (event) => {
			if (event.sport === sport) void load(sport);
		})
	);

	const isoDate = (at: number) => new Date(at).toISOString().slice(0, 10);
	const show = (field: ThresholdFact['field'], value: number) =>
		field === 'paceSeconds' ? formatPace(value) : `${value} ${field === 'hr' ? 'bpm' : 'W'}`;
	const name = (field: ThresholdFact['field']) =>
		field === 'ftp' ? 'FTP' : field === 'paceSeconds' ? 'Threshold pace' : 'Threshold heart rate';
	const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

	/** The change over 90 days in plain words; pace is compared in seconds per km. */
	function change(fact: ThresholdFact) {
		if (fact.earlier === null) return 'New in the last 90 days';
		const delta = fact.value - fact.earlier;
		if (delta === 0) return 'Same as 90 days ago';
		if (fact.field === 'paceSeconds')
			return `${Math.abs(delta)} s/km ${delta < 0 ? 'faster' : 'slower'} than 90 days ago`;
		return `${delta > 0 ? '+' : '−'}${Math.abs(delta)} ${fact.field === 'hr' ? 'bpm' : 'W'} on 90 days ago`;
	}
</script>

{#snippet stat(field: ThresholdFact['field'], fact: ThresholdFact | null)}
	<div class="stat">
		<dt>{name(field)}</dt>
		<dd class="value">{fact ? show(field, fact.value) : '--'}</dd>
		{#if fact}
			<dd>
				Since {isoDate(fact.since)}{fact.origin === 'estimate' ? ', estimated' : ''}
			</dd>
			<dd>{change(fact)}</dd>
			{#if fact.stale}
				<dd class="stale">
					<span aria-hidden="true">⚠</span> Set {days(fact.ageDays)} ago
				</dd>
			{/if}
		{:else}
			<dd>Not entered</dd>
		{/if}
	</div>
{/snippet}

<section class="summary" aria-labelledby="summary-heading">
	<h2 id="summary-heading" class="visually-hidden">{label} thresholds today</h2>
	{#if !result}
		<p role="status">Loading…</p>
	{:else if !result.ok}
		<p role="alert">{result.error}</p>
	{:else}
		{@const view = result.value}
		{@const field = view.unit === 'watts' ? 'ftp' : 'paceSeconds'}
		{@const current = view.primary}
		{@const suggestion = view.suggestion}
		{@const hrSuggestion = view.hrSuggestion}
		<dl class="strip">
			{@render stat(field, current)}
			{#if view.usesHr}{@render stat('hr', view.hr)}{/if}
			<div class="stat">
				<dt>Estimate</dt>
				<dd class="value">{suggestion ? show(field, suggestion.value) : '--'}</dd>
				{#if suggestion}<dd>From {isoDate(suggestion.effectiveFrom)}</dd>{/if}
			</div>
			{#if view.usesHr}
				<div class="stat">
					<dt>Heart rate estimate</dt>
					<dd class="value">{hrSuggestion ? show('hr', hrSuggestion.value) : '--'}</dd>
					{#if hrSuggestion}<dd>From {isoDate(hrSuggestion.effectiveFrom)}</dd>{/if}
				</div>
			{/if}
		</dl>

		<div class="review" role="status">
			{#if suggestion && (!current || suggestion.comparison !== 'similar')}
				<button type="button" onclick={() => use(suggestion, 'primary')}>
					Use {show(field, suggestion.value)}
				</button>
			{/if}
			{#if hrSuggestion && (!view.hr || hrSuggestion.comparison !== 'similar')}
				<button type="button" onclick={() => use(hrSuggestion, 'hr')}>
					Use {show('hr', hrSuggestion.value)}
				</button>
			{/if}
		</div>
	{/if}
</section>

<style>
	.strip {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
		gap: 0.75rem;
		margin: 1rem 0 0.75rem;
	}
	.stat {
		padding: 0.75rem 1rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 8px;
	}
	dt {
		font-weight: 650;
		color: var(--color-muted);
	}
	dd {
		margin: 0;
		font-size: 0.95rem;
	}
	.value {
		font-size: 1.6rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		color: var(--color-text-strong);
	}
	.stale {
		display: inline-block;
		margin-top: 0.25rem;
		padding: 0 0.4rem;
		border-radius: 4px;
		font-weight: 650;
		color: var(--color-warn-text);
		background: var(--color-warn-soft);
	}
	.review:empty {
		display: none;
	}
	.review {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
	}
	button {
		min-height: 48px;
		padding: 0.65rem 1rem;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	:focus-visible {
		outline: 3px solid var(--action);
		outline-offset: 3px;
	}
</style>
