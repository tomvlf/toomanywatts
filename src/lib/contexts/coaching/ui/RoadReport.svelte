<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDateTime } from '$lib/shared-kernel/format';
	import type { RoadCheck, RoadReport } from '../application/queries/road-report';
	import { messages } from './messages';

	/**
	 * The guardrails as a road report. Each state has its own sign shape as well as its word:
	 * a round sign for clear, a dashed square for a check that could not run, a warning triangle
	 * for one that fired. Unknown never looks like clear.
	 */
	let { report }: { report: RoadReport } = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** How many checks turned out a certain way. */
	const count = (state: RoadCheck['state']) =>
		report.checks.filter((check) => check.state === state).length;
	/** When the checks were done. */
	const when = $derived(report.checkedAt === null ? null : formatDateTime(report.checkedAt, 'day'));
	/** The result of all checks in one line. */
	const heading = $derived(
		report.checkedAt === null
			? m.report_not_checked
			: m.report_heading(count('clear'), count('unavailable'), count('fired'))
	);
	/** The words for each result. */
	const WORD = $derived({
		clear: m.state_clear,
		unavailable: m.state_unavailable,
		fired: m.state_fired,
		info: m.state_info
	} as const);
</script>

<section class="road" aria-labelledby="road-heading">
	<h2 id="road-heading">{heading}</h2>
	{#if report.checkedAt === null}
		<p class="note">--</p>
	{:else}
		<p class="note">{m.not_medical_line(when ?? '')}</p>
		<ul>
			{#each report.checks as check (check.id)}
				<li class="road-check {check.state}">
					<svg viewBox="0 0 26 26" aria-hidden="true">
						{#if check.state === 'clear'}
							<circle cx="13" cy="13" r="11" class="ring" />
							<path d="M8 13.5l3.2 3.2L18 9.5" class="mark" />
						{:else if check.state === 'unavailable'}
							<rect x="2.5" y="2.5" width="21" height="21" rx="3" class="ring" />
							<text x="13" y="18.5">?</text>
						{:else if check.state === 'info'}
							<circle cx="13" cy="13" r="11" class="ring" />
							<path d="M13 12v7" class="mark" /><circle cx="13" cy="8" r="1.4" class="dot" />
						{:else}
							<path d="M13 2.5L24.5 23h-23z" class="ring" />
							<path d="M13 9v7" class="mark" /><circle cx="13" cy="19.5" r="1.4" class="dot" />
						{/if}
					</svg>
					<div>
						<span class="name">{check.name}</span>
						<span class="state">{WORD[check.state]}</span>
						{#if check.rule}
							<p>{phrase(check.rule.explanation)} <code>{check.rule.id}</code></p>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.road {
		margin: 1.5rem 0;
	}
	h2 {
		font-size: 1.15rem;
		margin: 0 0 0.25rem;
	}
	.note {
		margin: 0 0 0.6rem;
		color: var(--color-muted);
		font-size: 0.92rem;
		max-width: 70ch;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
		gap: 0.4rem 1rem;
	}
	li {
		display: grid;
		grid-template-columns: 1.75rem 1fr;
		gap: 0.5rem;
		align-items: start;
		padding: 0.35rem 0;
	}
	li.unavailable,
	li.info,
	li.fired {
		grid-column: 1 / -1;
	}
	svg {
		width: 1.6rem;
		height: 1.6rem;
	}
	.ring {
		fill: var(--color-surface);
		stroke-width: 2.5;
	}
	.clear .ring {
		stroke: var(--color-ok);
	}
	.unavailable .ring {
		stroke: var(--color-control-border);
		stroke-dasharray: 4 2.5;
	}
	.info .ring {
		stroke: var(--color-control-border);
	}
	.fired .ring {
		stroke: var(--color-warn);
		stroke-linejoin: round;
	}
	.mark {
		fill: none;
		stroke: var(--color-text-strong);
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.dot {
		fill: var(--color-text-strong);
	}
	svg text {
		font-size: 14px;
		font-weight: 800;
		text-anchor: middle;
		fill: var(--color-text-strong);
	}
	.name {
		font-weight: 650;
	}
	.state {
		color: var(--color-muted);
		margin-inline-start: 0.35rem;
	}
	.fired .state {
		color: var(--color-text-strong);
		font-weight: 700;
	}
	li p {
		margin: 0.15rem 0 0;
		font-size: 0.9rem;
		max-width: 70ch;
	}
	code {
		font-size: 0.78rem;
		color: var(--color-muted);
	}
</style>
