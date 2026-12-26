// SPDX-License-Identifier: Apache-2.0
/**
 * @file The short texts on the Settings page, such as "3 left" or "Can't read".
 */

import type { AiConnection } from '$lib/contexts/ai-chat/application/dto';
import type { AnalysisStatus } from '$lib/contexts/analysis/application/dto';
import type { BasemapDto } from '$lib/contexts/app-shell/application/dto';
import type { ConnectionDto, DeviceKind, SavedDevice } from '$lib/contexts/devices/application/dto';
import { retiredProtocolNotice } from '$lib/contexts/devices/application/dto';
import type { IntervalsConnection, SyncStatus } from '$lib/contexts/integrations/application/dto';
import type { SnapshotInfo, StorageQuota } from '$lib/contexts/persistence/application/dto';
import { bytes } from '$lib/contexts/persistence/ui/bytes';
import type { Result } from '$lib/shared-kernel/types';
import type { AppStatusRow } from './app-status';
import type { PermissionRow } from './permissions';

/** What the Settings map writes on one card. The text always says the state in words. */
export type CardState = Readonly<{
	/** Data may flow now: the line to the card is solid. */
	on: boolean;
	/** The state in words. */
	text: string;
	/** The text is a failure reason, so it must stand out. */
	problem?: boolean;
}>;

/** A value that has not been read yet, or could not be. */
type Read<T> = Result<T> | null;

/** One row value of what stays here: `--` until it is read, never an invented value. */
const row =
	<T>(show: (value: T) => string) =>
	(read: Read<T>): string =>
		read === null ? '--' : read.ok ? show(read.value) : 'Can’t read';

/** One card: a failed read shows its reason on the card, not only in the panel behind it. */
const card =
	<T>(show: (value: T) => CardState) =>
	(read: Read<T>): CardState =>
		read === null
			? { on: false, text: '--' }
			: read.ok
				? show(read.value)
				: { on: false, text: read.error, problem: true };

/** The text of anything that is switched off. */
const OFF: CardState = { on: false, text: 'Off' };

/** How much room the app's data takes. */
export const storageValue = row((quota: StorageQuota) =>
	quota.persistent ? bytes(quota.usageBytes) : `${bytes(quota.usageBytes)}, not persistent`
);

/** How many activities still have to be analysed. */
export const analysisValue = row(({ pending, failed }: AnalysisStatus) =>
	pending ? `${pending} left` : failed.length ? `${failed.length} failed` : 'Done'
);

/** How many recovery copies there are. */
export const snapshotsValue = row((list: readonly SnapshotInfo[]) =>
	list.length ? String(list.length) : 'None'
);

/** The weight of the bike. */
export const bikeValue = row((kg: number) => `${kg} kg`);

/** The one app state worth a glance: an update that waits, else whether it works offline. */
export function appValue(rows: readonly AppStatusRow[] | null): string {
	/** The current value of one row; null when it is unknown. */
	const value = (id: AppStatusRow['id']) => rows?.find((found) => found.id === id)?.value ?? null;
	if (value('update') === 'Ready to apply') return 'Update ready';
	const offline = value('offline');
	return offline === null ? '--' : offline === 'Ready' ? 'Works offline' : 'Not offline yet';
}

/** Blocked or missing permissions by name; otherwise the app asks when it needs one. */
export function permissionsCard(rows: readonly PermissionRow[] | null): CardState {
	if (!rows) return { on: false, text: '--' };
	const missing = rows.filter(({ state }) => ['denied', 'off', 'unsupported'].includes(state));
	if (missing.length)
		return { on: false, text: missing.map(({ label, value }) => `${label}: ${value}`).join('. ') };
	const on = rows.some(({ state }) => state === 'granted');
	return { on, text: on ? 'Location allowed' : 'Asks first' };
}

/** How far one import phase is, as the import events report it. */
export type Phase = Readonly<{ done: number; total: number }>;
/** An import in progress: an archive is read and saved at the same time, one file only saved. */
export type RunningImport = Readonly<{ reading: Phase | null; saving: Phase | null }>;

/** How much of a phase is done, from 0 to 1. */
const share = (phase: Phase | null) => (phase?.total ? phase.done / phase.total : 0);

/** The running import in whole percent, else how many activities the last one added. */
export function importCard(running: RunningImport | null, imported: number | null): CardState {
	if (running) {
		const saved = share(running.saving);
		const done = running.reading ? (share(running.reading) + saved) / 2 : saved;
		return { on: true, text: `Importing ${Math.floor(100 * done)}%` };
	}
	return { on: false, text: imported === null ? 'Strava ZIP, FIT or GPX' : `${imported} imported` };
}

/** What goes to Intervals.icu, or why the last sync failed. */
export const intervalsCard = (
	connection: Read<IntervalsConnection | null>,
	sync: SyncStatus | null
): CardState =>
	card((link: IntervalsConnection | null) => {
		if (!link) return OFF;
		return sync?.lastError
			? { on: !sync.refused, text: sync.lastError, problem: true }
			: { on: true, text: 'Activities, plans, thresholds, wellness, both ways' };
	})(connection);

/** What goes to the AI service, when a key is saved. */
export const aiCard = card((link: AiConnection | null) =>
	link ? { on: true, text: 'Your question, one item, plan and summaries' } : OFF
);

/** What goes to the map website, when map pictures are on. */
export const tilesCard = card(({ tiles }: BasemapDto) =>
	tiles ? { on: true, text: 'Map area and IP address' } : OFF
);

/** One remembered or live device on the map. */
export type DeviceCard = CardState &
	Readonly<{
		/** The browser's own name for the device. */
		id: string;
		/** The name the maker gave it. */
		name: string;
		/** What it is. */
		kind: DeviceKind;
		/** The language it speaks. */
		protocol: SavedDevice['protocol'];
		/** False for a device saved under a protocol the app no longer speaks. */
		usable: boolean;
	}>;

/** What a device is, in the words of the map. */
const KINDS: Record<DeviceKind, string> = {
	trainer: 'Trainer',
	hr: 'Heart rate',
	csc: 'Speed and cadence',
	cps: 'Power meter',
	footpod: 'Footpod',
	controller: 'Controller'
};

/** A phone shows this many devices before the rest move into the Devices panel. */
const MAX_DEVICES = 4;

/** Live devices first, then remembered ones, newest first; `more` counts what did not fit. */
export function deviceCards(
	rows: readonly ConnectionDto[],
	saved: readonly SavedDevice[]
): { cards: DeviceCard[]; more: number } {
	const live = rows.flatMap((link): DeviceCard[] => {
		if (!link.device || link.state === 'disconnected') return [];
		const { id, name, kind } = link.device;
		const what = link.protocol === 'simulator' ? 'Simulated' : KINDS[kind];
		const connected = link.state === 'connected';
		const text = link.notice ?? `${what}, ${link.state}`;
		return [
			{
				id,
				name,
				kind,
				protocol: link.protocol,
				usable: true,
				on: connected,
				text,
				problem: !!link.notice
			}
		];
	});
	const known = [...saved]
		.sort((a, b) => b.lastConnectedAt - a.lastConnectedAt)
		.filter(({ id }) => !live.some((item) => item.id === id))
		.map(({ id, name, kind, protocol }): DeviceCard => {
			const usable = retiredProtocolNotice(protocol) === null;
			const error = rows.find((link) => link.device?.id === id)?.error;
			const what = protocol === 'simulator' ? 'Simulated' : KINDS[kind];
			return {
				id,
				name,
				kind,
				protocol,
				usable,
				on: false,
				text: error ?? (usable ? what : 'No longer supported'),
				problem: !!error || !usable
			};
		});
	const all = [...live, ...known];
	return { cards: all.slice(0, MAX_DEVICES), more: Math.max(0, all.length - MAX_DEVICES) };
}
