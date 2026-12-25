// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';

/** Point the externalized svelte runtime at its client build so the components mount. */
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

import { createRawSnippet, flushSync, mount, unmount, type Component } from 'svelte';
import FlowCard from './FlowCard.svelte';
import FlowSwitch from './FlowSwitch.svelte';
import SettingRow from './SettingRow.svelte';
import SettingsPanel from './SettingsPanel.svelte';

let view: Record<string, unknown> | undefined;
afterEach(() => {
	if (view) unmount(view);
	view = undefined;
	document.body.innerHTML = '';
});

/** Mount one component into a clean body and settle its first render. */
function render<Props extends Record<string, unknown>>(component: Component<Props>, props: Props) {
	view = mount(component, { target: document.body, props });
	flushSync();
	return document.body;
}
const html = (markup: string) => createRawSnippet(() => ({ render: () => markup }));

it('pairs a row label with its state, next step and action', () => {
	const body = render(SettingRow, {
		label: 'Location',
		value: 'Blocked',
		detail: 'Allow it in the browser’s site settings.',
		action: html('<a href="/routes">Open Routes</a>')
	});
	const [term] = body.querySelectorAll('dt');
	const values = [...body.querySelectorAll('dd')].map((dd) => dd.textContent);
	expect(term.textContent).toBe('Location');
	expect(values).toEqual(['Blocked', 'Allow it in the browser’s site settings.', 'Open Routes']);
});

it('shows -- for a state that is not known, never an invented one', () => {
	const body = render(SettingRow, { label: 'Bluetooth', value: null });
	expect([...body.querySelectorAll('dd')].map((dd) => dd.textContent)).toEqual(['--']);
});

it('makes a map card one link to its panel, with its state in words', () => {
	const body = render(FlowCard, {
		icon: 'tiles',
		title: 'Map background',
		panel: 'map',
		state: { on: true, text: 'Map area and IP address' },
		action: 'Open'
	});
	const link = body.querySelector('a')!;
	expect(link.getAttribute('href')).toBe('#map');
	expect(link.getAttribute('aria-haspopup')).toBe('dialog');
	expect(link.textContent).toContain('Map area and IP address');
	expect(body.querySelector('li')!.dataset.wire).toBe('on');
	expect(body.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
});

it('switches through the callback and leaves the shown state to its owner', () => {
	const asked: boolean[] = [];
	const body = render(FlowSwitch, {
		label: 'HRM-Dual',
		on: false,
		onchange: (on: boolean) => asked.push(on)
	});
	const button = body.querySelector('button')!;
	expect(button.getAttribute('role')).toBe('switch');
	expect(button.getAttribute('aria-label')).toBe('HRM-Dual');
	button.click();
	flushSync();
	expect(asked).toEqual([true]);
	// Nothing claims to be connected before it is.
	expect(button.getAttribute('aria-checked')).toBe('false');
});

/** jsdom has no modal dialogs: keep the open attribute and the close event honest. */
function modalDialogs() {
	const { prototype } = HTMLDialogElement;
	prototype.showModal = function () {
		this.open = true;
	};
	prototype.close = function () {
		this.open = false;
		this.dispatchEvent(new Event('close'));
	};
}

it('opens the panel the address names, labelled by its title, and asks to close it', () => {
	modalDialogs();
	let closes = 0;
	const panel = (current: string) =>
		render(SettingsPanel, {
			id: 'bike',
			title: 'Bike',
			current,
			onclose: () => closes++,
			children: html('<p>Inner control</p>')
		});
	const closed = panel('storage').querySelector('dialog')!;
	expect(closed.open).toBe(false);
	expect(closed.textContent).not.toContain('Inner control');
	unmount(view!);

	const dialog = panel('bike').querySelector('dialog')!;
	expect(dialog.open).toBe(true);
	expect(dialog.textContent).toContain('Inner control');
	expect(dialog.getAttribute('aria-label')).toBe('Bike');
	expect(dialog.querySelector('h2')?.textContent).toBe('Bike');
	dialog.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click();
	expect(closes).toBe(1);
	// Escape asks the same way: the address closes the panel, not the browser.
	const escape = new Event('cancel', { cancelable: true });
	dialog.dispatchEvent(escape);
	expect(escape.defaultPrevented).toBe(true);
	expect(closes).toBe(2);
});
