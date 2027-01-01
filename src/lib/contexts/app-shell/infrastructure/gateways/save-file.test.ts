// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { fileSaverPlugin, saveFile, type FileSaverPlugin } from './save-file';

const options = { fileName: 'climbs.csv', extensions: ['.csv'] };

/** A phone that keeps what it gets; `chosen` is whether the athlete picks a place. */
function phone({ chosen = true, full = false } = {}) {
	const parts: string[] = [];
	const plugin = {
		choose: vi.fn(async () => ({ chosen })),
		append: vi.fn(async ({ data }: { data: string }) => {
			if (full) throw new Error('No space left.');
			parts.push(atob(data));
		}),
		finish: vi.fn(async () => {}),
		cancel: vi.fn(async () => {})
	} satisfies FileSaverPlugin;
	return { plugin, text: () => parts.join('') };
}

it('hands a large file to the phone in parts and closes it', async () => {
	const { plugin, text } = phone();
	const content = 'a climb,8.4\r\n'.repeat(50_000);
	const saved = await saveFile(new Blob([content], { type: 'text/csv' }), options, plugin);
	expect(saved).toBe('climbs.csv');
	expect(plugin.choose).toHaveBeenCalledWith({ name: 'climbs.csv', type: 'text/csv' });
	expect(plugin.append.mock.calls.length).toBeGreaterThan(1);
	expect(text()).toBe(content);
	expect(plugin.finish).toHaveBeenCalledOnce();
});

it('reports going back as the browser does, and writes nothing', async () => {
	const { plugin } = phone({ chosen: false });
	await expect(saveFile(new Blob(['x']), options, plugin)).rejects.toMatchObject({
		name: 'AbortError'
	});
	expect(plugin.append).not.toHaveBeenCalled();
});

it('takes half a file back when the phone is full', async () => {
	const { plugin } = phone({ full: true });
	await expect(saveFile(new Blob(['x']), options, plugin)).rejects.toThrow('No space left.');
	expect(plugin.cancel).toHaveBeenCalledOnce();
	expect(plugin.finish).not.toHaveBeenCalled();
});

it('finds the plugin only in the Android app', () => {
	const { plugin } = phone();
	expect(fileSaverPlugin({ Capacitor: { Plugins: { FileSaver: plugin } } })).toBe(plugin);
	expect(fileSaverPlugin({})).toBeUndefined();
});
