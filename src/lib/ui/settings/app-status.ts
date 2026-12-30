// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds out whether the app is installed, works offline and is up to date.
 */

import { formatDate } from '$lib/shared-kernel/format';

/**
 * The build this page runs, injected at build time (`__TMW_BUILD__` in vite.config.ts). Two
 * installs that look the same can run different builds — an old service worker keeps serving
 * the one it installed — so the status names it to make the difference visible. A part the
 * build could not know is null and shows `--`, never a guess.
 */
declare const __TMW_BUILD__: Readonly<{ sha: string | null; date: string | null }>;
/** The build's identity; unknown parts are null rather than invented. */
const buildId: Readonly<{ sha: string | null; date: string | null }> =
	typeof __TMW_BUILD__ === 'undefined' ? { sha: null, date: null } : __TMW_BUILD__;

/** One row of the app's status. */
export interface AppStatusRow {
	/** What the row is about. */
	id: 'version' | 'install' | 'offline' | 'update';
	/** Its name on screen. */
	label: string;
	/** The state in words; null when the browser could not say, shown as `--`. */
	value: string | null;
	/** What it means, or what to do. */
	detail: string;
}

/** The build the status names: its commit and the day it was built, when the build knows them. */
export type Build = Readonly<{ sha: string | null; date: string | null }>;

/** What the probe reads from the browser. Reading never installs, updates or reloads. */
export interface AppProbe {
	/** The page runs as an installed app window, not in a browser tab. */
	installed: boolean;
	/** The part of the browser that keeps the app working offline; missing in some browsers. */
	serviceWorker?: {
		/** What serves this page now; null when nothing does. */
		controller: unknown;
		/** Asks whether a newer version is waiting. */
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
 * The build in words, `44ed74c3 · 30 Dec 2026`, so two installs can be compared; a part the
 * build could not know stays out rather than being guessed, and nothing known shows `--`.
 */
export const buildValue = (build: Build): string | null => {
	const when = build.date ? formatDate(build.date) : null;
	const words = [build.sha, when].filter((part): part is string => part != null);
	return words.length ? words.join(' · ') : null;
};

/**
 * Report the build, install, offline and update state for Settings. The actions stay on the
 * shell's own buttons, which also keep an update from being applied during a ride.
 */
export async function readAppStatus(
	probe: AppProbe,
	build: Build = buildId
): Promise<AppStatusRow[]> {
	const version: AppStatusRow = {
		id: 'version',
		label: 'Version',
		value: buildValue(build),
		detail: ''
	};
	const install: AppStatusRow = probe.installed
		? {
				id: 'install',
				label: 'Installed',
				value: 'Yes',
				detail: ''
			}
		: {
				id: 'install',
				label: 'Installed',
				value: 'No',
				detail: 'Use Install app at the top when offered.'
			};
	const worker = probe.serviceWorker;
	if (!worker)
		return [
			version,
			install,
			{
				id: 'offline',
				label: 'Works offline',
				value: 'Not available',
				detail: ''
			}
		];
	const offline: AppStatusRow = worker.controller
		? {
				id: 'offline',
				label: 'Works offline',
				value: 'Ready',
				detail: ''
			}
		: {
				id: 'offline',
				label: 'Works offline',
				value: 'Not ready yet',
				detail: 'Reload once while online.'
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
					detail: ''
				}
			: registration.found?.waiting
				? {
						id: 'update',
						label: 'Update',
						value: 'Ready to apply',
						detail: 'Use Apply update at the top (never during a ride).'
					}
				: {
						id: 'update',
						label: 'Update',
						value: 'None waiting',
						detail: ''
					};
	return [version, install, offline, update];
}
