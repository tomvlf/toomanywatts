// SPDX-License-Identifier: Apache-2.0
import type { WorkoutReference } from '../../model';

/**
 * Real rows from the generated calibrated workout index (domestique ZWO, Apache-2.0), projected
 * by the Workouts catalog ACL. Moderate difficulty is spaced as hard. Regenerate by hand when
 * calibration changes; values are TSS at threshold = 100.
 */
export const libraryCatalog: readonly WorkoutReference[] = [
	{
		id: 'library:endurance_steady_59pct_38min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 38,
		intensity: 'easy',
		estimatedTss: 25.8,
		emphasis: 'endurance'
	},
	{
		id: 'library:endurance_steady_64pct_36min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 36,
		intensity: 'easy',
		estimatedTss: 22.4,
		emphasis: 'endurance'
	},
	{
		id: 'library:z2_steady_68pct_45min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 45,
		intensity: 'easy',
		estimatedTss: 31.7,
		emphasis: 'endurance'
	},
	{
		id: 'library:endurance_steady_65pct_50min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 50,
		intensity: 'easy',
		estimatedTss: 30.7,
		emphasis: 'endurance'
	},
	{
		id: 'library:z2_steady_68pct_55min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 55,
		intensity: 'easy',
		estimatedTss: 36.3,
		emphasis: 'endurance'
	},
	{
		id: 'library:z2_steady_69pct_53min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 53,
		intensity: 'easy',
		estimatedTss: 39.7,
		emphasis: 'endurance'
	},
	{
		id: 'library:endurance_steady_62pct_65min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 65,
		intensity: 'easy',
		estimatedTss: 38.2,
		emphasis: 'endurance'
	},
	{
		id: 'library:z2_steady_68pct_90min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 90,
		intensity: 'easy',
		estimatedTss: 63.8,
		emphasis: 'endurance'
	},
	{
		id: 'library:endurance_steady_61pct_85min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 85,
		intensity: 'easy',
		estimatedTss: 52.3,
		emphasis: 'endurance'
	},
	{
		id: 'library:recovery_steady_50pct_32min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 32,
		intensity: 'easy',
		estimatedTss: 13.2,
		emphasis: 'recovery'
	},
	{
		id: 'library:recovery_steady_55pct_50min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 50,
		intensity: 'easy',
		estimatedTss: 24.8,
		emphasis: 'recovery'
	},
	{
		id: 'library:over_under_2x8min-2min_91pct_64min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 64,
		intensity: 'hard',
		estimatedTss: 80.6,
		emphasis: 'threshold'
	},
	{
		id: 'library:neuromuscular_3x5min_89pct_50min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 50,
		intensity: 'hard',
		estimatedTss: 49.6,
		emphasis: 'sweetspot'
	},
	{
		id: 'library:over_under_2x5min-3min_100pct_44min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 44,
		intensity: 'hard',
		estimatedTss: 43.1,
		emphasis: 'threshold'
	},
	{
		id: 'library:anaerobic_2x90s-3min_120pct_70min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 70.5,
		intensity: 'hard',
		estimatedTss: 76.3,
		emphasis: 'vo2'
	},
	{
		id: 'library:over_under_3x3min-2min_80pct_66min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 66,
		intensity: 'hard',
		estimatedTss: 66.9,
		emphasis: 'sweetspot'
	},
	{
		id: 'library:ftp_test_2x10min-10min_106pct_60min',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 60,
		intensity: 'hard',
		estimatedTss: 71.4,
		emphasis: 'test'
	}
];
