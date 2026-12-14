<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type {
		AdaptAfterMissedSessionsInput,
		AdaptAfterMissedSessionsResult
	} from '../application/use-cases/AdaptAfterMissedSessions';
	import { sportLabel, type AuditEntry, type PlanDto } from '../application/dto';
	import type { Result } from '$lib/shared-kernel/types';

	let {
		plan,
		audit,
		today,
		adapt
	}: {
		plan: PlanDto;
		audit: readonly AuditEntry[];
		today: string;
		adapt: (
			input: AdaptAfterMissedSessionsInput
		) => Promise<Result<AdaptAfterMissedSessionsResult>>;
	} = $props();

	// Selection is explicit user evidence; no absent recording is inferred as a miss.
	let selectedSessionIds = $state<string[]>([]);
	// A separate confirmation prevents a checkbox selection alone from revising the plan.
	let confirmed = $state(false);
	// Keep duplicate submissions out and expose each asynchronous outcome to assistive technology.
	let saving = $state<'review' | 'missed' | null>(null);
	let errorMessage = $state('');
	let successMessage = $state('');
	// Review audits exclude recorded sessions even when they are older than the guardrail window.
	const reviewedSessionIds = $derived(
		new Set(
			audit.flatMap((entry) => (entry.kind === 'session-reviewed' ? [entry.plannedSessionId] : []))
		)
	);
	// Only earlier, still-planned, unreviewed sessions are eligible; today's and future work stays untouched.
	const eligibleSessions = $derived(
		plan.weeks
			.flatMap((week) => week.sessions)
			.filter(
				(session) =>
					session.date < today &&
					session.status === 'planned' &&
					!reviewedSessionIds.has(session.id)
			)
	);

	/**
	 * Submit only selected past-session IDs after the separate confirmation.
	 * The application action persists the revision and audit before this form
	 * reports success; failures remain visible and keep the selection available.
	 */
	async function submit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (saving || selectedSessionIds.length === 0 || !confirmed) return;
		await runAdaptation('missed', [...selectedSessionIds]);
	}

	async function runAdaptation(action: 'review' | 'missed', missedSessionIds: string[]) {
		if (saving) return;
		saving = action;
		errorMessage = '';
		successMessage = '';
		const result = await adapt({
			planId: plan.id,
			missedSessionIds
		});
		saving = null;
		if (!result.ok) {
			errorMessage = result.error;
			return;
		}

		if (action === 'missed') {
			selectedSessionIds = [];
			confirmed = false;
			successMessage = 'Plan adapted. See the decision and plan history for the reasons.';
		} else {
			const { fromRevision, toRevision } = result.value.audit;
			successMessage =
				fromRevision === toRevision
					? 'Review saved. No plan changes. See the history for details.'
					: 'Plan updated. See the decision and plan history for the reasons.';
		}
	}
</script>

<section class="adaptation" aria-labelledby="review-heading">
	<h2 id="review-heading">Review training load</h2>
	<p>
		Check your saved training. Coach may reduce or withhold hard sessions but won’t mark anything
		missed.
	</p>
	<button type="button" disabled={saving !== null} onclick={() => runAdaptation('review', [])}>
		{saving === 'review' ? 'Reviewing training load...' : 'Review training load'}
	</button>

	<h2>Confirm missed sessions</h2>
	<p>
		Choose only sessions you know you missed. Missing recordings are not treated as proof. Sessions
		with a saved recording review are not listed.
	</p>
	<p>Incomplete local data can leave some guardrails unavailable; the audit explains which.</p>

	{#if eligibleSessions.length === 0}
		<p>No past planned sessions are ready to confirm.</p>
	{:else}
		<form onsubmit={submit}>
			<fieldset>
				<legend>Past planned sessions</legend>
				<ul>
					{#each eligibleSessions as session (session.id)}
						<li>
							<label class="session-option">
								<input
									type="checkbox"
									value={session.id}
									aria-label={`Confirm missed ${sportLabel(session.sport)} session on ${session.date}`}
									bind:group={selectedSessionIds}
								/>
								<span>
									<strong>
										{session.date}: {sportLabel(session.sport)}
										{session.intensity} session
									</strong>
									<small>{session.minutes} min · workout {session.workoutId}</small>
								</span>
							</label>
						</li>
					{/each}
				</ul>
			</fieldset>

			<label class="confirmation">
				<input type="checkbox" bind:checked={confirmed} />
				<span>I confirm these sessions were missed.</span>
			</label>

			<button
				type="submit"
				disabled={saving !== null || !confirmed || selectedSessionIds.length === 0}
			>
				{saving === 'missed' ? 'Updating plan...' : 'Adapt plan'}
			</button>
		</form>
	{/if}

	{#if errorMessage}
		<p class="feedback" role="alert" aria-live="assertive">{errorMessage}</p>
	{/if}
	{#if successMessage}
		<p class="feedback" role="status" aria-live="polite">{successMessage}</p>
	{/if}
</section>

<style>
	.adaptation {
		margin-top: 2rem;
		padding-block: 1.25rem;
		border-block: 1px solid var(--color-rule);
	}
	.adaptation h2 {
		font-size: clamp(1.25rem, 3.5vw, 1.65rem);
	}
	.adaptation > p {
		max-width: 62ch;
	}
	fieldset {
		margin: 1rem 0;
		padding: 0;
		border: 0;
	}
	legend {
		font-weight: 650;
	}
	ul {
		list-style: none;
		margin: 0.5rem 0 0;
		padding: 0;
	}
	li {
		border-top: 1px solid var(--color-border);
	}
	.session-option,
	.confirmation {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 48px;
		padding: 0.5rem 0.25rem;
		cursor: pointer;
	}
	.session-option input,
	.confirmation input {
		width: 1.25rem;
		height: 1.25rem;
		flex: none;
		accent-color: var(--color-ok);
	}
	.session-option small {
		display: block;
		color: var(--color-muted);
		overflow-wrap: anywhere;
	}
	.confirmation {
		margin-block: 0.75rem;
	}
	button {
		min-height: 48px;
		padding: 0.65rem 1rem;
	}
	:focus-visible {
		outline: 3px solid var(--action);
		outline-offset: 3px;
	}
	.feedback {
		max-width: 62ch;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
</style>
