<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The history import as a bar from the first day to today: the filled part is what is
imported, with the months in words beside it. The words carry the meaning, never the
color alone (DESIGN.md rule 6), and the bar exposes the same fraction to assistive
technology as a progressbar.
-->
<script lang="ts">
	import { importMonths, type ImportStatus } from '../application/queries/history';
	import { messages } from './messages';

	/** How far the import got, and the local day the span ends. */
	let { status, today }: { status: ImportStatus; today: string } = $props();
	/** The active language's words; the layout re-mounts the panel on a switch. */
	const m = messages();
	/** The progress in months and as a fraction. */
	const progress = $derived(importMonths(status, today));
	/** The bar's width as a whole percentage. */
	const pct = $derived(Math.round(progress.fraction * 100));
</script>

<div
	class="bar"
	role="progressbar"
	aria-valuemin={0}
	aria-valuemax={100}
	aria-valuenow={pct}
	aria-label={m.import_history}
>
	<div class="fill" style="width: {pct}%"></div>
</div>
<p class="months">{m.import_months(progress.done, progress.total)}</p>

<style>
	.bar {
		height: 0.75rem;
		margin-block: 0.5rem;
		border-radius: 999px;
		background: var(--color-action-soft);
		overflow: hidden;
	}
	.fill {
		height: 100%;
		border-radius: 999px;
		background: var(--action);
	}
	.months {
		margin: 0;
		color: var(--color-muted);
	}
</style>
