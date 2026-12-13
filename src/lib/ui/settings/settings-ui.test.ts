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
import DangerZone from './DangerZone.svelte';
import SettingRow from './SettingRow.svelte';
import SettingSection from './SettingSection.svelte';
import SettingsNav from './SettingsNav.svelte';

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

it('labels each section card by its heading and gives it a jump-list anchor', () => {
	const body = render(SettingSection, {
		id: 'athlete',
		title: 'Athlete',
		description: 'What load, zones and the coach read.',
		children: html('<p>Inner control</p>')
	});
	const section = body.querySelector('section')!;
	expect(section.id).toBe('athlete');
	const heading = document.getElementById(section.getAttribute('aria-labelledby')!);
	expect(heading?.tagName).toBe('H2');
	expect(heading?.textContent).toBe('Athlete');
	expect(section.textContent).toContain('What load, zones and the coach read.');
	expect(section.textContent).toContain('Inner control');
	expect(section.classList.contains('danger')).toBe(false);
});

it('omits the description paragraph when a section has none', () => {
	const body = render(SettingSection, {
		id: 'app',
		title: 'App',
		children: html('<p>Rows</p>')
	});
	expect(body.querySelectorAll('section > p')).toHaveLength(0);
});

it('sets the danger zone apart and says that every action asks for a typed word', () => {
	const body = render(DangerZone, { children: html('<form><button>Erase</button></form>') });
	const section = body.querySelector('section')!;
	expect(section.id).toBe('danger');
	expect(section.classList.contains('danger')).toBe(true);
	expect(document.getElementById(section.getAttribute('aria-labelledby')!)?.textContent).toBe(
		'Danger zone'
	);
	// The meaning is in words, not only in the red border.
	expect(section.textContent).toMatch(/cannot be undone/);
	expect(section.textContent).toMatch(/type a word/);
	// Never hidden: the action renders on load, not behind a disclosure.
	expect(section.querySelector('button')?.textContent).toBe('Erase');
	expect(section.querySelector('details')).toBeNull();
});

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

it('lists one fragment link per section in a labelled navigation landmark', () => {
	const body = render(SettingsNav, {
		sections: [
			{ id: 'athlete', title: 'Athlete' },
			{ id: 'danger', title: 'Danger zone' }
		]
	});
	const nav = body.querySelector('nav')!;
	expect(nav.getAttribute('aria-label')).toBe('Settings sections');
	expect(
		[...nav.querySelectorAll('a')].map((a) => [a.getAttribute('href'), a.textContent])
	).toEqual([
		['#athlete', 'Athlete'],
		['#danger', 'Danger zone']
	]);
});
