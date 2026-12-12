// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { sportId } from '$lib/shared-kernel/sports';
import type { SessionSavedEvent } from '$lib/contexts/riding/application/dto';
import type { SessionReview, SessionReviewAuditEntry } from '../../domain/model';
import type { Clock, PlanRepository, RecordingReader } from '../../domain/ports';
import { durationDeviation } from '../../domain/services/session-duration';
import { comparable, method } from '../../domain/services/sport-load';
import '../../domain/events';

/** Accept missing Analysis metrics but reject invalid measurements before computing deltas. */
const validMeasure = (value: number | null): boolean =>
	value === null || (Number.isFinite(value) && value >= 0);

/** Keep an unknown measurement distinct from a recorded zero in the saved explanation. */
const format = (value: number | null): string => (value === null ? '--' : `${value}`);
/** Mark excess over the prescription explicitly while leaving zero unsigned. */
const signed = (value: number | null): string =>
	value === null ? '--' : `${value > 0 ? '+' : ''}${value}`;

/**
 * Match a saved recording by its explicit plan and session IDs, never by date.
 * Ignore unplanned activity, reject broken associations, and audit a valid
 * comparison and mark an outstanding session completed without changing future prescriptions.
 */
async function reviewSavedSession(
	event: SessionSavedEvent,
	repo: PlanRepository,
	recordings: RecordingReader,
	clock: Clock,
	bus: EventBus,
	afterReview?: (review: SessionReview) => Promise<void>
): Promise<Result<SessionReview | null>> {
	if (event.planId === undefined && event.plannedSessionId === undefined) return ok(null);
	if (!event.planId || !event.plannedSessionId)
		return err(
			'Saved session must include both planId and plannedSessionId to review against a plan.'
		);
	if (!event.id.trim()) return err('Saved session recording ID is required.');

	const planResult = await repo.get(event.planId);
	if (!planResult.ok) return err(`Cannot load plan for saved session: ${planResult.error}`);
	if (!planResult.value) return err(`Plan ${event.planId} was not found for the saved session.`);
	const plan = planResult.value;
	const plannedSession = plan.weeks
		.flatMap((week) => week.sessions)
		.find((session) => session.id === event.plannedSessionId);
	if (!plannedSession)
		return err(`Planned session ${event.plannedSessionId} was not found in plan ${event.planId}.`);

	const recordingResult = await recordings.get(event.id);
	if (!recordingResult.ok)
		return err(`Cannot read saved recording ${event.id}: ${recordingResult.error}`);
	if (!recordingResult.value) return err(`Saved recording ${event.id} was not found in analysis.`);
	const recording = recordingResult.value;
	if (recording.id !== event.id)
		return err('Analysis returned a different recording ID than requested.');
	if (sportId(recording.sport) !== sportId(plannedSession.sport))
		return err('The saved session and planned workout have different sports.');
	if (!validMeasure(recording.durationMinutes) || !validMeasure(recording.tss))
		return err('Recording duration and TSS must be null or finite, non-negative measurements.');

	const at = clock.now();
	if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
		return err('Cannot review saved session: clock must supply a valid timestamp.');

	// Duration remains comparable even when different load methods preclude a TSS delta.
	const minutesDelta =
		recording.durationMinutes === null ? null : recording.durationMinutes - plannedSession.minutes;
	const tssDelta =
		!comparable(recording, plannedSession) ||
		recording.tss === null ||
		plannedSession.estimatedTss === null
			? null
			: recording.tss - plannedSession.estimatedTss;
	const appliedRules = [
		{
			id: 'planned-session-match',
			explanation: `Recording ${recording.id} is explicitly linked to planned session ${plannedSession.id}.`
		},
		{
			id: 'duration-review',
			explanation:
				recording.durationMinutes === null
					? `Actual duration is unavailable (--); planned duration ${plannedSession.minutes} min; no difference can be calculated.`
					: `Actual duration ${format(recording.durationMinutes)} min; planned duration ${plannedSession.minutes} min; difference ${signed(minutesDelta)} min.`
		},
		{
			id: 'load-review',
			explanation:
				tssDelta === null
					? `TSS comparison is unavailable: load is missing or methods differ (actual: ${method(recording)}, planned: ${method(plannedSession)}); missing load is not treated as zero.`
					: `Actual ${method(recording)} ${format(recording.tss)}; planned ${method(plannedSession)} ${format(plannedSession.estimatedTss)}; difference ${signed(tssDelta)}.`
		}
	];
	const confidence =
		recording.durationMinutes !== null && tssDelta !== null ? plan.confidence : 'low';
	const deviation = durationDeviation(
		plannedSession.id,
		plannedSession.minutes,
		recording.durationMinutes
	);
	if (deviation) appliedRules.push(deviation);
	const completesSession = plannedSession.status === 'planned';
	if (completesSession) {
		appliedRules.push({
			id: 'linked-session-completed',
			explanation:
				'The linked recording closes this planned session. Completion does not mean the prescribed duration or load was reached. Future sessions are unchanged.'
		});
	}
	// Deduplicate event delivery across plan revisions, not distinct recordings of one session.
	const id = `${event.planId}:review:${plannedSession.id}:${recording.id}`;
	const review: SessionReview = {
		id,
		planId: event.planId,
		plannedSessionId: plannedSession.id,
		recordingId: recording.id,
		sport: sportId(recording.sport),
		loadMethod: method(recording),
		plannedLoadMethod: method(plannedSession),
		at,
		plannedMinutes: plannedSession.minutes,
		actualMinutes: recording.durationMinutes,
		minutesDelta,
		plannedTss: plannedSession.estimatedTss,
		actualTss: recording.tss,
		tssDelta,
		explanation: appliedRules.map((rule) => `${rule.id}: ${rule.explanation}`).join('\n'),
		confidence,
		appliedRules
	};
	const audit: SessionReviewAuditEntry = { ...review, kind: 'session-reviewed' };
	const updated = completesSession
		? {
				...plan,
				revision: plan.revision + 1,
				weeks: plan.weeks.map((week) =>
					week.sessions.includes(plannedSession)
						? {
								...week,
								sessions: week.sessions.map((session) =>
									session === plannedSession
										? { ...session, status: 'completed' as const }
										: session
								)
							}
						: week
				)
			}
		: plan;
	const saved = await repo.recordSessionReview(audit, updated, plan.revision);
	if (!saved.ok) return err(`Cannot record session review: ${saved.error}`);
	if (saved.value) {
		bus.emit('SessionReviewed', {
			id,
			planId: review.planId,
			plannedSessionId: review.plannedSessionId,
			recordingId: review.recordingId,
			auditId: audit.id
		});
	}
	// A replay can recover an adaptation that did not commit after the review did.
	await afterReview?.(review);
	return ok(review);
}

/**
 * Subscribe to SessionSaved at composition time and return the unsubscribe
 * handle. The event producer does not await review; route Result errors to
 * the injected reporter and emit SessionReviewed only for a new audit.
 */
export const ReviewSession = (
	repo: PlanRepository,
	recordings: RecordingReader,
	clock: Clock,
	bus: EventBus,
	onError: (message: string) => void,
	afterReview?: (review: SessionReview) => Promise<void>
) => {
	const pending = new Map<string, Promise<void>>();
	return bus.on('SessionSaved', (event) => {
		if (event.planId === undefined && event.plannedSessionId === undefined) return;
		const key = event.planId ?? '';
		// Two recordings may arrive together; each review must read the preceding revision.
		const next = (pending.get(key) ?? Promise.resolve())
			.then(async () => {
				const result = await reviewSavedSession(event, repo, recordings, clock, bus, afterReview);
				if (!result.ok) onError(result.error);
			})
			.catch((cause: unknown) => onError(`Cannot review saved session: ${String(cause)}`));
		pending.set(key, next);
		void next.finally(() => {
			if (pending.get(key) === next) pending.delete(key);
		});
	});
};
