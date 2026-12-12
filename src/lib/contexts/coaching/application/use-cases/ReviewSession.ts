import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { SessionSavedEvent } from '$lib/contexts/riding/application/dto';
import type { SessionReview, SessionReviewAuditEntry } from '../../domain/model';
import type { Clock, PlanRepository, RecordingReader } from '../../domain/ports';
import '../../domain/events';

const validMeasure = (value: number | null): boolean =>
	value === null || (Number.isFinite(value) && value >= 0);

const format = (value: number | null): string => (value === null ? '--' : `${value}`);
const signed = (value: number | null): string =>
	value === null ? '--' : `${value > 0 ? '+' : ''}${value}`;

async function reviewSavedSession(
	event: SessionSavedEvent,
	repo: PlanRepository,
	recordings: RecordingReader,
	clock: Clock,
	bus: EventBus
): Promise<Result<SessionReview | null>> {
	if (event.planId === undefined && event.plannedSessionId === undefined) return ok(null);
	if (!event.planId || !event.plannedSessionId)
		return err(
			'Saved ride must include both planId and plannedSessionId to review against a plan.'
		);
	if (!event.id.trim()) return err('Saved ride recording ID is required.');

	const planResult = await repo.get(event.planId);
	if (!planResult.ok) return err(`Cannot load plan for saved ride: ${planResult.error}`);
	if (!planResult.value) return err(`Plan ${event.planId} was not found for the saved ride.`);
	const plannedSession = planResult.value.weeks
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
	if (!validMeasure(recording.durationMinutes) || !validMeasure(recording.tss))
		return err('Recording duration and TSS must be null or finite, non-negative measurements.');

	const at = clock.now();
	if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
		return err('Cannot review saved session: clock must supply a valid timestamp.');

	const minutesDelta =
		recording.durationMinutes === null ? null : recording.durationMinutes - plannedSession.minutes;
	const tssDelta =
		recording.tss === null || plannedSession.estimatedTss === null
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
					? 'TSS comparison is unavailable because actual or planned TSS is missing; missing load is not treated as zero.'
					: `Actual TSS ${format(recording.tss)}; planned TSS ${format(plannedSession.estimatedTss)}; difference ${signed(tssDelta)}.`
		}
	];
	const confidence =
		recording.durationMinutes !== null &&
		recording.tss !== null &&
		plannedSession.estimatedTss !== null
			? planResult.value.confidence
			: 'low';
	const id = `${event.planId}:review:${plannedSession.id}:${recording.id}`;
	const review: SessionReview = {
		id,
		planId: event.planId,
		plannedSessionId: plannedSession.id,
		recordingId: recording.id,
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
	const saved = await repo.recordSessionReview(audit);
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
	return ok(review);
}

export const ReviewSession = (
	repo: PlanRepository,
	recordings: RecordingReader,
	clock: Clock,
	bus: EventBus,
	onError: (message: string) => void
) =>
	bus.on('SessionSaved', (event) => {
		void reviewSavedSession(event, repo, recordings, clock, bus).then((result) => {
			if (!result.ok) onError(result.error);
		});
	});
