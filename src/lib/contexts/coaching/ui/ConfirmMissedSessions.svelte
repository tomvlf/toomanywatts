<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDate, hours } from '$lib/shared-kernel/format';
	import type {
		AdaptAfterMissedSessionsInput,
		AdaptAfterMissedSessionsResult
	} from '../application/use-cases/AdaptAfterMissedSessions';
	import { sportLabel, type AuditEntry, type PlanDto } from '../application/dto';
	import type { Result } from '$lib/shared-kernel/types';
	import { messages } from './messages';

	/** Lets the athlete say which sessions they missed, and lets the coach check the plan again. */
	let {
		plan,
		audit,
		today,
		adapt
	}: {
		/** The plan. */
		plan: PlanDto;
		/** The record of what the coach decided. */
		audit: readonly AuditEntry[];
		/** Today. */
		today: string;
		/** Changes the plan after missed sessions. */
		adapt: (
			input: AdaptAfterMissedSessionsInput
		) => Promise<Result<AdaptAfterMissedSessionsResult>>;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	// Selection is explicit user evidence; no absent recording is inferred as a miss.
	let selectedSessionIds = $state<string[]>([]);
	// A separate confirmation prevents a checkbox selection alone from revising the plan.
	let confirmed = $state(false);
	// Keep duplicate submissions out and expose each asynchronous outcome to assistive technology.
	let saving = $state<'review' | 'missed' | null>(null);
	/** What went wrong, in words. */
	let errorMessage = $state('');
	/** What happened, in words. */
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

	/** Asks the coach to check or change the plan, and shows the result. */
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
			successMessage = m.plan_adapted;
		} else {
			const { fromRevision, toRevision } = result.value.audit;
			successMessage = fromRevision === toRevision ? m.no_changes : m.plan_updated;
		}
	}
</script>

<section class="adaptation" aria-labelledby="review-heading">
	<h2 id="review-heading">{m.review_load}</h2>
	<button type="button" disabled={saving !== null} onclick={() => runAdaptation('review', [])}>
		{saving === 'review' ? m.reviewing : m.review}
	</button>

	<h2>{m.missed_sessions}</h2>

	{#if eligibleSessions.length === 0}
		<p>--</p>
	{:else}
		<form onsubmit={submit}>
			<fieldset>
				<legend>{m.past_sessions}</legend>
				<ul>
					{#each eligibleSessions as session (session.id)}
						<li>
							<label class="session-option">
								<input
									type="checkbox"
									value={session.id}
									aria-label={m.confirm_missed_aria(sportLabel(session.sport), session.date)}
									bind:group={selectedSessionIds}
								/>
								<span>
									<strong>
										{formatDate(session.date, 'weekdayDay')} · {sportLabel(session.sport)}
										{session.intensity === 'hard' ? m.kind_hard_low : m.kind_easy_low}
									</strong>
									<small>{hours(session.minutes)}</small>
								</span>
							</label>
						</li>
					{/each}
				</ul>
			</fieldset>

			<label class="confirmation">
				<input type="checkbox" bind:checked={confirmed} />
				<span>{m.i_missed_these}</span>
			</label>

			<button
				type="submit"
				disabled={saving !== null || !confirmed || selectedSessionIds.length === 0}
			>
				{saving === 'missed' ? m.updating : m.adapt_plan}
			</button>
		</form>
	{/if}

	{#if errorMessage}
		<p class="feedback" role="alert" aria-live="assertive">{phrase(errorMessage)}</p>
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
		width: 1.5rem;
		height: 1.5rem;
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
		outline: 3px solid var(--color-focus);
		outline-offset: 3px;
	}
	.feedback {
		max-width: 62ch;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
</style>
