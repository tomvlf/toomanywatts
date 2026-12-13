// SPDX-License-Identifier: Apache-2.0

export interface AppStatusRow {
	id: 'install' | 'offline' | 'update';
	label: string;
	/** The state in words; null when the browser could not say, shown as `--`. */
	value: string | null;
	detail: string;
}

/** What the probe reads from the browser. Reading never installs, updates or reloads. */
export interface AppProbe {
	/** The page runs as an installed app window, not in a browser tab. */
	installed: boolean;
	serviceWorker?: {
		controller: unknown;
		getRegistration: () => Promise<{ waiting: unknown } | undefined>;
	};
}

/** Read the installed window state from the display-mode media query. */
export const browserAppProbe = (): AppProbe => ({
	installed: matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay)')
		.matches,
	serviceWorker: 'serviceWorker' in navigator ? navigator.serviceWorker : undefined
});

/**
 * Report install, offline and update state for Settings. The actions stay on the shell's
 * own buttons, which also keep an update from being applied during a ride.
 */
export async function readAppStatus(probe: AppProbe): Promise<AppStatusRow[]> {
	const install: AppStatusRow = probe.installed
		? {
				id: 'install',
				label: 'Installed',
				value: 'Yes',
				detail: 'Opens in its own window from your home screen or app list.'
			}
		: {
				id: 'install',
				label: 'Installed',
				value: 'No, running in a browser tab',
				detail: 'When the browser offers it, Install app appears at the top of the page.'
			};
	const worker = probe.serviceWorker;
	if (!worker)
		return [
			install,
			{
				id: 'offline',
				label: 'Works offline',
				value: 'Not available in this browser',
				detail: 'Pages need a connection to load.'
			}
		];
	const offline: AppStatusRow = worker.controller
		? {
				id: 'offline',
				label: 'Works offline',
				value: 'Ready',
				detail:
					'Training, history and analysis work without a connection. Uploads, AI chat and new map tiles wait for one.'
			}
		: {
				id: 'offline',
				label: 'Works offline',
				value: 'Not ready yet',
				detail: 'Reload once while online to keep a copy of the app on this device.'
			};
	const registration = await worker.getRegistration().then(
		(found) => ({ found }),
		() => null
	);
	const update: AppStatusRow =
		registration === null
			? {
					id: 'update',
					label: 'Update',
					value: null,
					detail: 'The browser did not report whether an update is waiting.'
				}
			: registration.found?.waiting
				? {
						id: 'update',
						label: 'Update',
						value: 'Ready to apply',
						detail: 'Use Apply update at the top of the page. It is never applied during a ride.'
					}
				: {
						id: 'update',
						label: 'Update',
						value: 'None waiting',
						detail: 'The browser looks for a new version when the app opens.'
					};
	return [install, offline, update];
}
