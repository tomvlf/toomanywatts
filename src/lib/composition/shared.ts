// SPDX-License-Identifier: Apache-2.0
/**
 * @file Things every part of the app shares: the message board, the clock, and whether a ride is going
 * on.
 */

import { trackRepository } from '../contexts/outdoor/infrastructure/repositories/tracks.idb';
import { ridesElsewhere } from '../contexts/riding/infrastructure/gateways/live-rides';
import { browserImportLock } from '../contexts/persistence/infrastructure/import-lock';
import { recordStore } from '../contexts/persistence/infrastructure/database';
import { EventBus } from '../shared-kernel/events';
import type { ClockPort } from '../shared-kernel/types';

/** Shared across lazy entry points so cockpit events reach the already registered review listener. */
export const bus = new EventBus();
/** A background step after a committed change failed; the shell shows it apart from offline support. */
export const backgroundFailure = (message: string) => bus.emit('BackgroundTaskFailed', { message });
/** One import, sync, restore or erase at a time, over all open tabs. */
export const importLock = browserImportLock();
/** The wall clock every context is given here; it reads `Date.now` on each call, not at import. */
export const clock: ClockPort = { now: () => Date.now() };
/** Saved tracks, for Analysis, Integrations and Outdoor; it opens the database only when read. */
export const tracks = trackRepository(recordStore('outdoor.tracks'));
/** Report a rejected background step instead of leaving an unhandled rejection. */
export const reportFailure = (prefix: string) => (error: unknown) =>
	backgroundFailure(`${prefix}: ${error instanceof Error ? error.message : String(error)}`);
/**
 * Run once the page is idle, at the latest after `timeout` ms. Where idle callbacks do not
 * exist, run on the next turn of the event loop instead of never.
 */
export function whenIdle(run: () => void, timeout: number) {
	if ('requestIdleCallback' in globalThis) requestIdleCallback(() => run(), { timeout });
	else setTimeout(run, 0);
}
/**
 * Cache the in-flight promise, not just its result: parallel route loads must not subscribe
 * twice. A rejection is forgotten, so a failed load (an offline chunk, a storage error) is
 * retried by the next caller instead of failing every page until a reload.
 */
export function loadOnce<T>(load: () => Promise<T>): () => Promise<T> {
	let pending: Promise<T> | undefined;
	return () =>
		(pending ??= load().catch((error: unknown) => {
			pending = undefined;
			throw error;
		}));
}
/** Whether another tab of the app is recording a ride. */
const elsewhere = ridesElsewhere();
/** Whether this tab is recording a ride. */
let riding = false;
bus.on('RideStarted', () => (riding = true));
bus.on('RideEnded', () => (riding = false));
/** Whether a ride runs in this tab or another, so integrations and AI send nothing then. */
export const rideInProgress = () => riding || elsewhere.active();
/**
 * Resolves once the first cross-tab lock query has completed. A page that checks `rideInProgress`
 * on mount must await this first: the query is async, and a fresh page load has not heard any
 * broadcast from a ride that started before it opened.
 */
export const ridesSettled: Promise<void> = elsewhere.settled;
