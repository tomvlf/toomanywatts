import type { ChatRepository } from '../../../ai-chat/domain/ports';
import type { RecordingRepository } from '../../../analysis/domain/ports';
import type { RouteRepository, TrackRepository } from '../../../outdoor/domain/ports';
import { withTrainingDB } from '../db';
export { planRepository } from './plan.idb';

type ReadOnlyStores =
	'ai-chat.conversations' | 'analysis.recordings' | 'outdoor.routes' | 'outdoor.tracks';
function reader<S extends ReadOnlyStores>(name: S) {
	return {
		list: () => withTrainingDB((db) => db.getAll(name)),
		get: (id: string) => withTrainingDB((db) => db.get(name, id))
	};
}

export const conversationRepository = (): ChatRepository => reader('ai-chat.conversations');
export const recordingRepository = (): RecordingRepository => reader('analysis.recordings');
export const routeRepository = (): RouteRepository => reader('outdoor.routes');
export const trackRepository = (): TrackRepository => reader('outdoor.tracks');
