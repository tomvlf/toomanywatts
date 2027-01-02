// SPDX-License-Identifier: Apache-2.0
/** @file Who the pictures show, the man or the woman, and keeping their files on the device for offline use. */
import type { Person } from '../ui/art/figure-files';
import { localBodyChoiceStore } from '../contexts/analysis/infrastructure/repositories/body-choice.local';

/**
 * The chosen person; the man until somebody chooses. It answers at once, so a page never starts with
 * the wrong one.
 */
export function chosenPerson(): Person {
	const choice = localBodyChoiceStore().read();
	return (choice.ok && choice.value) || 'man';
}

/**
 * Starts storing the pictures of the chosen person, once the service worker has installed the app
 * itself. An app in a native shell brings its files along, and while developing nothing is stored.
 */
export function keepChosenFigures(): void {
	if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
	void navigator.serviceWorker.ready.then(async () => {
		const { keepFigures } = await import('../ui/art/figure-files');
		await keepFigures(chosenPerson());
	});
}
