<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDateTime } from '$lib/shared-kernel/format';
	import type { GoalWarningsDto } from '../application/queries/goal-warnings';

	/** Shows the warnings about a goal plan. They never change the plan. */
	let {
		view,
		checking,
		error,
		recheck
	}: {
		/** The result of the last check; null when there is none. */
		view: GoalWarningsDto | null;
		/** True while a check runs. */
		checking: boolean;
		/** What went wrong, in words. */
		error: string;
		/** Checks the plan again. */
		recheck: () => void;
	} = $props();

	/** The real warnings. */
	const warnings = $derived(view?.warnings.filter(({ status }) => status !== 'info') ?? []);
	/** Facts that are not a warning. */
	const figures = $derived(view?.warnings.filter(({ status }) => status === 'info') ?? []);
	/** When the check was done. */
	const when = $derived(view ? formatDateTime(view.checkedAt, 'day') : null);
</script>

<section class="warnings" aria-labelledby="goal-warnings-heading">
	<div class="head">
		<div>
			<h2 id="goal-warnings-heading">Guardrail warnings</h2>
			<p class="note">
				Warning-only: these checks never change your sessions, targets or plan revision. Not medical
				advice.
			</p>
		</div>
		<button type="button" onclick={recheck} disabled={checking}>
			{checking ? 'Checking…' : 'Recheck warnings'}
		</button>
	</div>

	{#if error}
		<p class="error" role="alert">
			Couldn't check the guardrails. Your plan is unchanged. {error}
		</p>
	{:else if checking && !view}
		<p role="status">Checking saved evidence…</p>
	{:else if view}
		<p class="note">
			Checked {when} · plan revision {view.planRevision} unchanged
		</p>
		{#if warnings.length === 0}
			<p class="none">
				No guardrail warnings were recorded in this evaluation. This is not a safety approval.
			</p>
		{:else}
			<details class="warning-details">
				<summary>
					<span class="closed-label">
						Show {warnings.length}
						{warnings.length === 1 ? 'warning' : 'warnings'}
					</span>
					<span class="open-label">Hide warnings</span>
				</summary>
				<ul>
					{#each warnings as warning (warning.id)}
						<li class="warning-item {warning.status}">
							<strong>{warning.status === 'warning' ? 'Warning' : 'Data unavailable'}</strong>
							<p>{warning.explanation}</p>
							<code>{warning.ruleId}</code>
						</li>
					{/each}
				</ul>
			</details>
		{/if}
		{#each figures as figure (figure.id)}
			<p class="note">{figure.explanation}</p>
		{/each}
	{:else}
		<p class="note">--</p>
	{/if}
</section>

<style>
	.warnings {
		margin: 1.5rem 0;
		padding: 1rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-inline-start: 4px solid var(--color-warn);
		border-radius: 12px;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 1rem;
		flex-wrap: wrap;
	}
	h2 {
		font-size: 1.15rem;
		margin: 0 0 0.25rem;
	}
	.note {
		margin: 0.25rem 0 0.6rem;
		color: var(--color-muted);
		font-size: 0.92rem;
		max-width: 70ch;
	}
	button {
		min-width: 44px;
		min-height: 44px;
		padding: 0.55rem 0.8rem;
		border: 1px solid var(--color-control-border);
		border-radius: 99px;
		background: var(--color-surface);
		color: var(--color-text-strong);
		font: inherit;
		font-weight: 650;
		cursor: pointer;
	}
	button:hover:not(:disabled) {
		background: var(--color-warn-tint);
	}
	button:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	button:disabled {
		cursor: wait;
	}
	.error {
		color: var(--color-danger);
		font-weight: 650;
		max-width: 70ch;
	}
	.none {
		max-width: 70ch;
	}
	.warning-details {
		margin-top: 0.75rem;
	}
	summary {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0.55rem 0.8rem;
		border: 1px solid var(--color-control-border);
		border-radius: 99px;
		background: var(--color-surface);
		color: var(--color-text-strong);
		font-weight: 650;
		cursor: pointer;
	}
	summary:hover {
		background: var(--color-warn-tint);
	}
	summary:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.open-label {
		display: none;
	}
	.warning-details[open] .open-label {
		display: inline;
	}
	.warning-details[open] .closed-label {
		display: none;
	}
	ul {
		list-style: none;
		margin: 0.75rem 0 0;
		padding: 0;
		display: grid;
		gap: 0.65rem;
	}
	li {
		padding: 0.65rem 0.75rem;
		border: 1px solid var(--color-border);
		border-radius: 8px;
	}
	li.warning {
		background: var(--color-warn-soft);
	}
	li.unavailable {
		border-style: dashed;
	}
	li p {
		margin: 0.2rem 0;
		max-width: 70ch;
	}
	code {
		font-size: 0.78rem;
		color: var(--color-muted);
		overflow-wrap: anywhere;
	}
	@media (max-width: 32rem) {
		button {
			width: 100%;
		}
	}
</style>
