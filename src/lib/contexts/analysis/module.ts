import { readCoachingAdaptationEvidence } from './application/queries/coaching-adaptation';
import { readRecordingForCoaching } from './application/queries/recording-review';

export type AnalysisRecordingQueries = Readonly<{
	readRecordingForCoaching: typeof readRecordingForCoaching;
	readCoachingAdaptationEvidence: typeof readCoachingAdaptationEvidence;
}>;

type AnalysisRegistrar = Readonly<{
	bindAnalysisRecordingQueries(queries: AnalysisRecordingQueries): void;
}>;

export function register(container: AnalysisRegistrar): void {
	container.bindAnalysisRecordingQueries({
		readRecordingForCoaching,
		readCoachingAdaptationEvidence
	});
}
