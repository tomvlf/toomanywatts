<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatClock } from '$lib/shared-kernel/units';
	import type { ActivityDetailDto } from '../../application/queries/activity-detail';

	/**
	 * The three to seven numbers most visits need, first on the page (DESIGN.md rule 1). Only
	 * metrics the sport supports appear; a supported metric without a value shows `--`.
	 */
	let { detail }: { detail: ActivityDetailDto } = $props();

	const record = $derived(detail.recording);
	const metrics = $derived(detail.sport?.metrics ?? []);
	const pace = $derived(detail.sport?.unit === 'pace');
	const decoupling = $derived(record.performance?.decoupling ?? null);
	const eddington = $derived(record.performance?.eddington ?? null);
	/** Kept in script: markup whitespace around a unit is reflowed by the formatter. */
	const OUT_OF_TEN = ' / 10';
	const method = $derived(record.loadMethod ?? record.performance?.loadMethod ?? 'TSS');
</script>

<dl class="training-stats" aria-label="Activity summary">
	<div>
		<dt>Active time</dt>
		<dd>{formatClock(detail.activeSeconds)}</dd>
	</div>
	{#if metrics.includes('load')}
		<div>
			<dt>Load</dt>
			<dd>
				{#if record.tss == null}--{:else}{Math.round(record.tss)}
					<span class="unit">{method === 'none' ? 'TSS' : method}</span>{/if}
			</dd>
		</div>
	{/if}
	{#if metrics.includes('decoupling')}
		<div>
			<dt>{pace ? 'Pa:HR drift' : 'Pw:HR drift'}</dt>
			<dd>{decoupling == null ? '--' : `${decoupling.toFixed(1)}%`}</dd>
		</div>
	{/if}
	{#if metrics.includes('eddington')}
		<div>
			<dt>Eddington</dt>
			<dd>{eddington ?? '--'}</dd>
		</div>
	{/if}
	{#if !record.simulated}
		<div>
			<dt>Session effort</dt>
			<dd>
				{#if record.sessionRpe == null}--{:else}{record.sessionRpe}<span class="unit">
						{OUT_OF_TEN}
					</span>{/if}
			</dd>
		</div>
	{/if}
</dl>
{#if record.performance?.loadReason && metrics.includes('load')}
	<p class="reason">Load: {record.performance.loadReason}</p>
{/if}

<style>
	.unit {
		font-size: 0.55em;
		font-weight: 650;
		letter-spacing: 0;
		color: var(--color-muted);
	}
	.reason {
		color: var(--color-muted);
		max-width: 62ch;
	}
</style>
