<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { FormDto } from '../application/queries/progress';

	/**
	 * Fitness (CTL), fatigue (ATL) and form (TSB) as three tiles with the day they describe.
	 * Estimates from saved load, not readiness; unknown values show `--`. `source` names what
	 * the estimate came from, the load method unless given.
	 */
	type Reading = Pick<FormDto, 'day' | 'ctl' | 'atl' | 'tsb'> & { method?: string };
	let { form, source }: { form: Reading | null; source?: string } = $props();
	const value = (number: number | null | undefined) =>
		number == null ? '--' : String(Math.round(number));
	const date = (day: string) =>
		new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, {
			day: 'numeric',
			month: 'short',
			year: 'numeric',
			timeZone: 'UTC'
		});
</script>

<dl class="tiles" aria-label="Fitness, fatigue and form">
	<div>
		<dt>Fitness <abbr title="Chronic training load">CTL</abbr></dt>
		<dd>{value(form?.ctl)}</dd>
	</div>
	<div>
		<dt>Fatigue <abbr title="Acute training load">ATL</abbr></dt>
		<dd>{value(form?.atl)}</dd>
	</div>
	<div>
		<dt>Form <abbr title="Training stress balance">TSB</abbr></dt>
		<dd>{value(form?.tsb)}</dd>
	</div>
</dl>
<p class="as-of">
	{#if form}Estimated from {source ?? form.method} up to {date(form.day)}.{:else}No load history
		yet.{/if}
</p>

<style>
	.tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.5rem;
		margin: 0.5rem 0 0.25rem;
	}
	.tiles div {
		padding: 0.6rem 0.75rem;
		border: 1px solid var(--color-border-soft);
		border-radius: 0.5rem;
		background: var(--color-surface);
		min-width: 0;
	}
	dt {
		font-size: 0.85rem;
		color: var(--color-muted);
	}
	dd {
		margin: 0.2rem 0 0;
		font-size: 1.6rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	abbr {
		text-decoration: none;
	}
	.as-of {
		font-size: 0.85rem;
		color: var(--color-muted);
		margin: 0 0 0.75rem;
	}
</style>
