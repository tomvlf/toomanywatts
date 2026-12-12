import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { AppliedRule } from '../model';

const FTP_METHODS = {
	ramp: { seconds: 60, factor: 0.75 },
	'ramp-lite': { seconds: 60, factor: 0.75 },
	'twenty-minute': { seconds: 1200, factor: 0.95 },
	'eight-minute': { seconds: 480, factor: 0.9 }
} as const;

export type PowerEffort = Readonly<{
	method: keyof typeof FTP_METHODS;
	/** One slot per elapsed second of the effort, excluding warm-up; gaps are null. */
	powerWatts: ReadonlyArray<number | null>;
}>;

export type RampProtocolInput = Readonly<{
	variant: 'ramp' | 'ramp-lite';
	referenceFtpWatts: number | null;
	maxTargetWatts: number;
}>;

export type WeeklyVolumeInput = Readonly<{
	requestedMinutes: number;
	availableMinutes: number;
	recentWeeklyMinutes: number | null;
}>;

const positive = (value: number): boolean => Number.isFinite(value) && value > 0;

export function estimateFtp(effort: PowerEffort | null) {
	if (effort === null) return ok(null);
	if (!Object.hasOwn(FTP_METHODS, effort.method)) return err('Unknown FTP estimation method.');
	const { seconds, factor } = FTP_METHODS[effort.method];
	let sum = 0;
	let consecutive = 0;
	let best = 0;
	for (let i = 0; i < effort.powerWatts.length; i++) {
		const watts = effort.powerWatts[i];
		if (watts === null) {
			sum = 0;
			consecutive = 0;
			continue;
		}
		if (!Number.isFinite(watts) || watts < 0)
			return err('Power samples must be finite non-negative watts or null.');
		if (consecutive >= seconds) sum -= effort.powerWatts[i - seconds]!;
		sum += watts;
		consecutive++;
		if (!Number.isFinite(sum)) return err('Power samples exceed the supported numerical range.');
		if (consecutive >= seconds) best = Math.max(best, sum);
	}
	const bestMeanWatts = best / seconds;
	const watts = Math.round(bestMeanWatts * factor);
	return ok(watts > 0 ? { watts, bestMeanWatts, seconds, factor, method: effort.method } : null);
}

type RampStep = Readonly<{
	kind: 'warm-up' | 'effort';
	seconds: number;
	targetWatts: number;
}>;

export function buildRampProtocol(
	input: RampProtocolInput | null
): Result<readonly RampStep[] | null> {
	if (input === null) return ok(null);
	const { variant, referenceFtpWatts, maxTargetWatts } = input;
	if (variant !== 'ramp' && variant !== 'ramp-lite') return err('Unknown FTP ramp variant.');
	if (!positive(maxTargetWatts) || (referenceFtpWatts !== null && !positive(referenceFtpWatts)))
		return err('Ramp target ceiling and any supplied reference FTP must be positive finite watts.');
	if (referenceFtpWatts === null) return ok(null);

	const increment = variant === 'ramp' ? 6 : 3;
	const end = variant === 'ramp' ? 202 : 163;
	const ceiling = Math.min(maxTargetWatts, 2000);
	const steps: RampStep[] = [];
	for (let percent = 46; percent <= end; percent += increment) {
		const targetWatts = Math.round(referenceFtpWatts * (percent / 100));
		if (targetWatts > ceiling) break;
		if (targetWatts < 1) return err('Reference FTP is too low to set a positive ramp target.');
		steps.push({
			kind: percent === 46 ? 'warm-up' : 'effort',
			seconds: percent === 46 ? 300 : 60,
			targetWatts
		});
	}
	if (steps.length < 2) return err('The ramp ceiling does not allow a warm-up and an effort step.');
	return ok(steps);
}

export function assessWeeklyVolume(input: WeeklyVolumeInput) {
	const { requestedMinutes, availableMinutes, recentWeeklyMinutes } = input;
	if (
		!positive(requestedMinutes) ||
		!Number.isFinite(availableMinutes) ||
		availableMinutes < 0 ||
		(recentWeeklyMinutes !== null &&
			(!Number.isFinite(recentWeeklyMinutes) || recentWeeklyMinutes < 0))
	)
		return err(
			'Weekly volume requires positive requested minutes and non-negative calendar and observed minutes.'
		);
	const calendarGapMinutes = Math.max(0, requestedMinutes - availableMinutes);
	const recentVolumeGapMinutes =
		recentWeeklyMinutes === null ? null : Math.max(0, requestedMinutes - recentWeeklyMinutes);
	const appliedRules: AppliedRule[] = [
		calendarGapMinutes > 0
			? {
					id: 'calendar-volume-gap',
					explanation: `Requested volume exceeds available time by ${calendarGapMinutes} minutes per week.`
				}
			: { id: 'calendar-volume-fits', explanation: 'Requested volume fits the calendar.' }
	];
	appliedRules.push(
		recentVolumeGapMinutes === null
			? {
					id: 'recent-volume-unavailable',
					explanation: 'Recent weekly volume is unknown; training capacity cannot be inferred.'
				}
			: recentVolumeGapMinutes > 0
				? {
						id: 'recent-volume-gap',
						explanation: `Requested volume exceeds observed weekly volume by ${recentVolumeGapMinutes} minutes; calendar fit does not establish readiness for the increase.`
					}
				: {
						id: 'within-observed-volume',
						explanation:
							'Requested volume does not exceed observed weekly volume. This does not establish readiness or goal feasibility.'
					}
	);
	return ok({ calendarGapMinutes, recentVolumeGapMinutes, appliedRules });
}
