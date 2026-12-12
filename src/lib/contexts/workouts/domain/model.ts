import type { ID } from '$lib/shared-kernel/types';
export type Workout = Readonly<{
	id: ID;
	name: string;
	sport: 'Ride' | 'Run';
	steps: readonly Readonly<{ minutes: number; percent: number }>[];
}>;
export const builtins: readonly Workout[] = [
	{
		id: 'cadence',
		name: 'Cadence ladder',
		sport: 'Ride',
		steps: [
			{ minutes: 5, percent: 50 },
			{ minutes: 5, percent: 65 },
			{ minutes: 5, percent: 75 },
			{ minutes: 5, percent: 85 },
			{ minutes: 5, percent: 95 },
			{ minutes: 5, percent: 45 }
		]
	},
	{
		id: 'endurance',
		name: 'Steady endurance',
		sport: 'Ride',
		steps: [
			{ minutes: 10, percent: 50 },
			{ minutes: 40, percent: 70 },
			{ minutes: 10, percent: 45 }
		]
	},
	{
		id: 'tempo',
		name: 'Tempo repeats',
		sport: 'Run',
		steps: [
			{ minutes: 10, percent: 60 },
			{ minutes: 8, percent: 85 },
			{ minutes: 4, percent: 55 },
			{ minutes: 8, percent: 85 },
			{ minutes: 5, percent: 50 }
		]
	}
];
