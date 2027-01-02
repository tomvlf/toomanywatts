// SPDX-License-Identifier: Apache-2.0
/** @file Keeps the pictures of the chosen man or woman on the device, so they are there offline. */
import { localBodyChoiceStore } from '../contexts/analysis/infrastructure/repositories/body-choice.local';

/**
 * Starts storing the pictures of the chosen person, once the service worker has installed the app
 * itself. An app in a native shell brings its files along, and while developing nothing is stored.
 */
export function keepChosenFigures(): void {
	if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
	void navigator.serviceWorker.ready.then(async () => {
		const { keepFigures } = await import('../ui/art/figure-files');
		const choice = localBodyChoiceStore().read();
		await keepFigures((choice.ok && choice.value) || 'man');
	});
}
