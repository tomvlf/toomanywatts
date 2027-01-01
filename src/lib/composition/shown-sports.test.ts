// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { refreshShownSports, shownSports } from './shown-sports.svelte';

const ids = () => shownSports.list.map(({ id }) => id);

it('offers swimming and rowing only to somebody who does them', async () => {
	expect(ids()).toEqual(['ride', 'run']);
	await refreshShownSports('ride', async () => ok(['ride']));
	expect(ids()).toEqual(['ride', 'run']);
	await refreshShownSports('ride', async () => ok(['swim']));
	expect(ids()).toEqual(['ride', 'run', 'swim']);
	await refreshShownSports('ride', async () => ok(['row']));
	expect(ids()).toEqual(['ride', 'run', 'row']);
	await refreshShownSports('ride', async () => ok([]));
	expect(ids()).toEqual(['ride', 'run']);
});

it('keeps the chosen sport while it reads, and after a failed read', async () => {
	const reading = refreshShownSports('swim', async () => err('closed'));
	expect(ids()).toEqual(['ride', 'run', 'swim']);
	await reading;
	expect(ids()).toEqual(['ride', 'run', 'swim']);
	await refreshShownSports('swim', () => Promise.reject(new Error('closed')));
	expect(ids()).toEqual(['ride', 'run', 'swim']);
});
