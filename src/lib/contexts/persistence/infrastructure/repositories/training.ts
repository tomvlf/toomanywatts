import type { ChatRepository } from '../../../ai-chat/domain/ports';
import type { RecordingRepository } from '../../../analysis/domain/ports';
import type { RouteRepository, TrackRepository } from '../../../outdoor/domain/ports';
import { withTrainingDB } from '../db';
import { defaultSport } from '$lib/shared-kernel/sports';
export { planRepository } from './plan.idb';

type ReadOnlyStores =
	'ai-chat.conversations' | 'analysis.recordings' | 'outdoor.routes' | 'outdoor.tracks';
function reader<S extends ReadOnlyStores>(name: S) {
	function normalize<T extends { id: string }>(row: T) {
		return name === 'ai-chat.conversations' || 'sport' in row
			? row
			: { ...row, sport: defaultSport };
	}
	return {
		list: () => withTrainingDB(async (db) => (await db.getAll(name)).map(normalize)),
		get: (id: string) =>
			withTrainingDB(async (db) => {
				const row = await db.get(name, id);
				return row && normalize(row);
			})
	};
}

export const conversationRepository = (): ChatRepository => reader('ai-chat.conversations');
export const recordingRepository = (): RecordingRepository => reader('analysis.recordings');
export const routeRepository = (): RouteRepository => reader('outdoor.routes');
export const trackRepository = (): TrackRepository => reader('outdoor.tracks');
