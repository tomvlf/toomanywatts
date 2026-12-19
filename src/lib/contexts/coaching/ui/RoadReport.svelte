<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { RoadCheck, RoadReport } from '../application/queries/road-report';

	/**
	 * The guardrails as a road report. Each state has its own sign shape as well as its word:
	 * a round sign for clear, a dashed square for a check that could not run, a warning triangle
	 * for one that fired. Unknown never looks like clear.
	 */
	let { report }: { report: RoadReport } = $props();

	const count = (state: RoadCheck['state']) =>
		report.checks.filter((check) => check.state === state).length;
	const when = $derived(
		report.checkedAt === null
			? null
			: new Date(report.checkedAt).toLocaleString(undefined, {
					day: 'numeric',
					month: 'short',
					hour: '2-digit',
					minute: '2-digit'
				})
	);
	const heading = $derived(
		report.checkedAt === null
			? 'Road report: not checked yet'
			: `Road report: ${[
					`${count('clear')} clear`,
					count('unavailable') ? `${count('unavailable')} cannot be checked` : null,
					count('fired') ? `${count('fired')} reached a limit` : null
				]
					.filter(Boolean)
					.join(', ')}`
	);
	const WORD = {
		clear: 'clear',
		unavailable: 'cannot be checked',
		fired: 'limit reached'
	} as const;
</script>

<section class="road" aria-labelledby="road-heading">
	<h2 id="road-heading">{heading}</h2>
	{#if report.checkedAt === null}
		<p class="note">
			The coach runs its guardrails after each linked session, check-in or recording statement, or
			when you choose Review training load under Missed sessions and replanning.
		</p>
	{:else}
		<p class="note">
			Last checked {when}. Guardrails are software limits, not injury predictions or medical advice.
		</p>
		{#if count('unavailable') >= 3}
			<p class="note">
				Most checks need to know that every session is recorded. Tell the coach from which date that
				is true under Missed sessions and replanning.
			</p>
		{/if}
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
						{:else}
							<path d="M13 2.5L24.5 23h-23z" class="ring" />
							<path d="M13 9v7" class="mark" /><circle cx="13" cy="19.5" r="1.4" class="dot" />
						{/if}
					</svg>
					<div>
						<span class="name">{check.name}</span>
						<span class="state">{WORD[check.state]}</span>
						{#if check.rule}
							<p>{check.rule.explanation} <code>{check.rule.id}</code></p>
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
