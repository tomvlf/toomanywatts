// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';

/** Point the externalized svelte runtime at its client build so the component mounts. */
vi.mock('svelte', async () => {
	const { createRequire } = await import('node:module');
	const clientEntry = createRequire(import.meta.url)
		.resolve('svelte/package.json')
		.replace('package.json', 'src/index-client.js');
	return await import(clientEntry);
});
vi.mock('svelte/internal/init-operations', async () => {
	const { createRequire } = await import('node:module');
	const real = createRequire(import.meta.url)
		.resolve('svelte/package.json')
		.replace('package.json', 'src/internal/init-operations.js');
	return await import(real);
});

import { flushSync, mount, tick, unmount } from 'svelte';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import ClimbsExport from './ClimbsExport.svelte';

let view: Record<string, unknown> | undefined;
afterEach(() => {
	if (view) unmount(view);
	view = undefined;
	document.body.innerHTML = '';
});

async function run(props: {
	exportClimbsCsv: () => Promise<Result<string>>;
	save: (csv: string) => Promise<void>;
}) {
	view = mount(ClimbsExport, { target: document.body, props });
	flushSync();
	document.querySelector('button')!.click();
	for (let i = 0; i < 5; i++) await tick();
	flushSync();
	return {
		status: document.querySelector('[role=status]')!.textContent,
		alert: document.querySelector('[role=alert]')!.textContent
	};
}

it('saves the exported CSV and says so', async () => {
	const save = vi.fn(async (_csv: string) => {});
	const shown = await run({ exportClimbsCsv: async () => ok('id,trackId\r\n'), save });
	expect(save).toHaveBeenCalledWith('id,trackId\r\n');
	expect(shown).toEqual({ status: 'Climbs exported as climbs.csv.', alert: '' });
});

it('reports a failed export without saving anything', async () => {
	const save = vi.fn(async (_csv: string) => {});
	const shown = await run({
		exportClimbsCsv: async () => err('Cannot export climbs: blocked'),
		save
	});
	expect(save).not.toHaveBeenCalled();
	expect(shown).toEqual({ status: '', alert: 'Cannot export climbs: blocked' });
});

it('treats a cancelled save dialog as no failure', async () => {
	const save = vi.fn(async (_csv: string): Promise<void> => {
		throw new DOMException('cancelled', 'AbortError');
	});
	const shown = await run({ exportClimbsCsv: async () => ok('x'), save });
	expect(shown).toEqual({ status: '', alert: '' });
});
