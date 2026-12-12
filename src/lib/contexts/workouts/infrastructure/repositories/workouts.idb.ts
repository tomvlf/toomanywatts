import { builtins, type Workout } from '../../domain/model';
import type { WorkoutRepository } from '../../domain/ports';
import type { DatabasePort } from '../../../persistence/domain/ports';
export function workouts(store: DatabasePort<Workout>): WorkoutRepository {
	let seeded: Promise<void> | undefined;
	const ready = () => (seeded ??= store.appendMissing(builtins));
	return {
		async appendMissing(rows) {
			await ready();
			await store.appendMissing(rows);
		},
		async list() {
			await ready();
			return store.list();
		},
		async get(id) {
			await ready();
			return store.get(id);
		}
	};
}
