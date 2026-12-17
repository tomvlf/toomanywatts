// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import type { AthleteNamedClimb } from '../../../analysis/domain/ports';
import { backupStores, laterBackupStores } from '../../domain/model';
import { athleteClimbRepository } from './terrain.idb';

afterEach(async () => deleteDB('tmw'));

const named: AthleteNamedClimb = {
	id: 'athlete:g',
	name: 'Kerkhofstraat',
	groupId: 'g',
	sourceClimbId: 't1:0-50',
	checkpoints: [
		{ lat: 50.8, lng: 4 },
		{ lat: 50.8002, lng: 4 }
	],
	lengthM: 25,
	namedAt: 1
};

it('saves, renames and removes the athlete names in their own store', async () => {
	const repository = athleteClimbRepository();
	expect(await repository.list()).toEqual([]);
	expect(await repository.save(named)).toEqual({ ok: true, value: undefined });
	expect(await repository.save({ ...named, name: 'Renamed', namedAt: 2 })).toMatchObject({
		ok: true
	});
	expect(await repository.list()).toEqual([{ ...named, name: 'Renamed', namedAt: 2 }]);
	expect(await repository.get('athlete:g')).toMatchObject({ name: 'Renamed' });
	expect(await repository.remove('athlete:g')).toEqual({ ok: true, value: undefined });
	expect(await repository.get('athlete:g')).toBeUndefined();
});

it('backs the names up, and accepts older backups without them', () => {
	expect(backupStores).toContain('analysis.athleteClimbs');
	expect(laterBackupStores).toContain('analysis.athleteClimbs');
});
