// SPDX-License-Identifier: Apache-2.0
/**
 * @file Android's own backup: the actions for Settings, and the copy that is renewed once a day.
 */

import { phoneBackup as bindPhoneBackup } from '../contexts/persistence/module';
import type { PhoneBackup } from '../contexts/persistence/application/use-cases/KeepPhoneBackup';
import { replacing } from './integrations';
import { backgroundFailure, bus, reportFailure, rideInProgress, whenIdle } from './shared';

/** The one set of actions, so Settings and the daily renewal never write at once. */
let actions: PhoneBackup | undefined;
/** The actions, or undefined outside the Android app. */
export const phoneBackup = () => (actions ??= bindPhoneBackup(bus, replacing, rideInProgress));

/** Whether the renewal already runs, so that it never starts twice. */
let started = false;
/**
 * Renew the copy when the app starts or comes back to the front; without the athlete's choice
 * that does nothing.
 */
export function startPhoneBackup() {
	const phone = phoneBackup();
	if (!phone || started) return;
	started = true;
	/** Renew in the quiet; a failure is said, as the athlete counts on this copy. */
	const renew = () =>
		void phone
			.refresh()
			.then((renewed) => {
				if (!renewed.ok) backgroundFailure(renewed.error);
			})
			.catch(reportFailure("Cannot renew the copy for Android's backup"));
	whenIdle(renew, 30_000);
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible') whenIdle(renew, 30_000);
	});
}
/** Whether a copy came along from another phone and still waits for an answer. */
export async function phoneCopyWaits() {
	const status = await phoneBackup()?.status();
	return !!status?.ok && status.value.state === 'found';
}
