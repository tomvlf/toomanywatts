// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { type StoredNamedClimbAttempt } from '../../../domain/ports';
import {
	memoryAthleteClimbRepository,
	memoryClimbRepository,
	memoryNamedClimbAttemptRepository
} from '../../../domain/memory';
import type { StoredClimb } from '../../../domain/terrain/rows';
import { NameClimb, RemoveClimbName } from './NameClimb';

const climb = (id: string, groupId: string, lng = 4): StoredClimb => ({
	id,
	trackId: id.split(':')[0],
	groupId,
	startIdx: 0,
	endIdx: 50,
	startM: 0,
	endM: 500,
	lengthM: 500,
	gain: 30,
	loss: 0,
	avgGrade: 6,
	steepest100: null,
	steepest500: null,
	steepest1000: null,
	fiets: 0.2,
	category: null,
	polyline: [
		{ lat: 50.8, lng },
		{ lat: 50.8045, lng }
	]
});

function setup() {
	const climbs = memoryClimbRepository([climb('t1:0-50', 'g'), climb('t2:0-50', 'g', 4.0001)]);
	const athleteClimbs = memoryAthleteClimbRepository();
	const requeueNamed = vi.fn(async () => ok({ performance: 0, terrain: 0, named: 2 }));
	const name = NameClimb({ climbs, athleteClimbs, clock: fixedClock(9_000), requeueNamed });
	const remove = RemoveClimbName({ climbs, athleteClimbs, requeueNamed });
	return { athleteClimbs, requeueNamed, name, remove };
}

describe('NameClimb', () => {
	it('stores one name for the group and reruns named matching', async () => {
		const { athleteClimbs, requeueNamed, name } = setup();
		const named = await name('t1:0-50', 'Kerkhofstraat');
		expect(named).toMatchObject({
			ok: true,
			value: { id: 'athlete:g', name: 'Kerkhofstraat', sourceClimbId: 't1:0-50', namedAt: 9_000 }
		});
		expect(athleteClimbs.rows()).toHaveLength(1);
		expect(requeueNamed).toHaveBeenCalledOnce();
	});

	it('renames from any climb of the group, keeping the first path', async () => {
		const { athleteClimbs, name } = setup();
		await name('t1:0-50', 'Old');
		const renamed = await name('t2:0-50', 'New');
		expect(renamed).toMatchObject({ ok: true, value: { name: 'New', sourceClimbId: 't1:0-50' } });
		expect(athleteClimbs.rows()).toMatchObject([{ id: 'athlete:g', name: 'New' }]);
	});

	it('renames and removes a name whose group got another ID in a rebuild', async () => {
		const { athleteClimbs, requeueNamed, name } = setup();
		await name('t1:0-50', 'Old');
		const deps = {
			climbs: memoryClimbRepository([climb('t1:0-50', 'rebuilt')]),
			athleteClimbs,
			namedAttempts: memoryNamedClimbAttemptRepository([
				{ trackId: 't1', namedClimbId: 'athlete:g', startIdx: 0, endIdx: 50 }
			] as StoredNamedClimbAttempt[]),
			requeueNamed
		};
		await NameClimb({ ...deps, clock: fixedClock(9_500) })('t1:0-50', 'New');
		expect(athleteClimbs.rows()).toMatchObject([{ id: 'athlete:g', name: 'New' }]);
		expect(await RemoveClimbName(deps)('t1:0-50')).toMatchObject({ ok: true });
		expect(athleteClimbs.rows()).toEqual([]);
	});

	it('refuses an invalid name or an unknown climb without storing anything', async () => {
		const { athleteClimbs, requeueNamed, name } = setup();
		expect(await name('t1:0-50', '  ')).toMatchObject({ ok: false });
		expect(await name('missing', 'Hill')).toEqual(err('This climb is not on this device.'));
		expect(athleteClimbs.rows()).toEqual([]);
		expect(requeueNamed).not.toHaveBeenCalled();
	});

	it('reports a failed rerun instead of claiming the name reached every ride', async () => {
		const { athleteClimbs, requeueNamed, name } = setup();
		requeueNamed.mockResolvedValueOnce(err('Storage is full.') as never);
		expect(await name('t1:0-50', 'Hill')).toEqual(
			err('The name is saved, but not yet on every ride: Storage is full.')
		);
		// The name itself was committed; the next start reconciles and matches again.
		expect(athleteClimbs.rows()).toHaveLength(1);
	});
});

describe('RemoveClimbName', () => {
	it('forgets the group name and reruns named matching', async () => {
		const { athleteClimbs, requeueNamed, name, remove } = setup();
		await name('t1:0-50', 'Hill');
		expect(await remove('t2:0-50')).toEqual(ok(undefined));
		expect(athleteClimbs.rows()).toEqual([]);
		expect(requeueNamed).toHaveBeenCalledTimes(2);
	});
});
