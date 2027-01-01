// SPDX-License-Identifier: Apache-2.0
/**
 * @file The short texts on the Settings page, such as "3 left" or "Can't read".
 * The words come from the shared UI messages catalog, read inside each function body.
 */

import type { AiConnection } from '$lib/contexts/ai-chat/application/dto';
import type { AnalysisStatus } from '$lib/contexts/analysis/application/dto';
import type { BasemapDto } from '$lib/contexts/app-shell/application/dto';
import type { ConnectionDto, DeviceKind, SavedDevice } from '$lib/contexts/devices/application/dto';
import { retiredProtocolNotice } from '$lib/contexts/devices/application/dto';
import type { IntervalsConnection, SyncStatus } from '$lib/contexts/integrations/application/dto';
import { syncProblem } from '$lib/contexts/integrations/ui/sync-problem';
import type { SnapshotInfo, StorageQuota } from '$lib/contexts/persistence/application/dto';
import { bytes } from '$lib/contexts/persistence/ui/bytes';
import type { Result } from '$lib/shared-kernel/types';
import { messages } from '$lib/ui/messages';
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
		read === null ? '--' : read.ok ? show(read.value) : messages().cant_read;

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
const off = (): CardState => ({ on: false, text: messages().off });

/** How much room the app's data takes. */
export const storageValue = row((quota: StorageQuota) => {
	const m = messages();
	const size = bytes(quota.usageBytes);
	return quota.persistent ? size : m.storage_not_persistent(size);
});

/** How many activities still have to be analysed. */
export const analysisValue = row(({ pending, failed }: AnalysisStatus) => {
	const m = messages();
	return pending
		? m.analysis_left(pending)
		: failed.length
			? m.analysis_failed(failed.length)
			: m.analysis_done;
});

/** How many activities are here more than once. */
export const doublesValue = row((groups: readonly unknown[]) =>
	groups.length ? String(groups.length) : messages().doubles_none
);

/** How many recovery copies there are. */
export const snapshotsValue = row((list: readonly SnapshotInfo[]) =>
	list.length ? String(list.length) : messages().snapshots_none
);

/** The weight of the bike. */
export const bikeValue = row((kg: number) => `${kg} kg`);

/** The one app state worth a glance: an update that waits, else whether it works offline. */
export function appValue(rows: readonly AppStatusRow[] | null): string {
	const m = messages();
	/** The row of one id; undefined while nothing is read. */
	const row = (id: AppStatusRow['id']) => rows?.find((found) => found.id === id);
	if (row('update')?.state === 'ready') return m.app_update_ready;
	const offline = row('offline');
	if (!offline) return '--';
	return offline.state === 'ready' ? m.status_offline : m.app_not_offline;
}

/** Blocked or missing permissions by name; otherwise the app asks when it needs one. */
export function permissionsCard(rows: readonly PermissionRow[] | null): CardState {
	const m = messages();
	if (!rows) return { on: false, text: '--' };
	const missing = rows.filter(({ state }) => ['denied', 'off', 'unsupported'].includes(state));
	if (missing.length)
		return {
			on: false,
			text: missing.map(({ label, value }) => m.permission_state(label, value)).join('. ')
		};
	const on = rows.some(({ state }) => state === 'granted');
	return { on, text: on ? m.permissions_location_allowed : m.permissions_asks_first };
}

/** How far one import phase is, as the import events report it. */
export type Phase = Readonly<{ done: number; total: number }>;
/** An import in progress: an archive is read and saved at the same time, one file only saved. */
export type RunningImport = Readonly<{ reading: Phase | null; saving: Phase | null }>;

/** How much of a phase is done, from 0 to 1. */
const share = (phase: Phase | null) => (phase?.total ? phase.done / phase.total : 0);

/** The running import in whole percent, else how many activities the last one added. */
export function importCard(running: RunningImport | null, imported: number | null): CardState {
	const m = messages();
	if (running) {
		const saved = share(running.saving);
		const done = running.reading ? (share(running.reading) + saved) / 2 : saved;
		return { on: true, text: m.import_importing(Math.floor(100 * done)) };
	}
	return {
		on: false,
		text: imported === null ? m.import_formats : m.import_imported(imported)
	};
}

/** What goes to Intervals.icu, or why the last sync failed. */
export const intervalsCard = (
	connection: Read<IntervalsConnection | null>,
	sync: SyncStatus | null
): CardState =>
	card((link: IntervalsConnection | null) => {
		if (!link) return off();
		return sync?.lastError
			? { on: !sync.refused, text: syncProblem(sync.lastError), problem: true }
			: { on: true, text: messages().intervals_both_ways };
	})(connection);

/** What goes to the AI service, when a key is saved. */
export const aiCard = card((link: AiConnection | null) =>
	link ? { on: true, text: messages().ai_goes_out } : off()
);

/** What goes to the map website, when map pictures are on. */
export const tilesCard = card(({ tiles }: BasemapDto) =>
	tiles ? { on: true, text: messages().tiles_goes_out } : off()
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

/** What a device is, in the words of the map, in the active language. */
const kinds = (): Record<DeviceKind, string> => {
	const m = messages();
	return {
		trainer: m.kind_trainer,
		hr: m.kind_hr,
		csc: m.kind_csc,
		cps: m.kind_cps,
		footpod: m.kind_footpod,
		controller: m.kind_controller
	};
};

/** A phone shows this many devices before the rest move into the Devices panel. */
const MAX_DEVICES = 4;

/** Live devices first, then remembered ones, newest first; `more` counts what did not fit. */
export function deviceCards(
	rows: readonly ConnectionDto[],
	saved: readonly SavedDevice[]
): { cards: DeviceCard[]; more: number } {
	const m = messages();
	const KINDS = kinds();
	const live = rows.flatMap((link): DeviceCard[] => {
		if (!link.device || link.state === 'disconnected') return [];
		const { id, name, kind } = link.device;
		const what = link.protocol === 'simulator' ? m.simulated : KINDS[kind];
		const connected = link.state === 'connected';
		const text = link.notice ?? m.device_text(what, m.device_state(link.state));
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
			const what = protocol === 'simulator' ? m.simulated : KINDS[kind];
			return {
				id,
				name,
				kind,
				protocol,
				usable,
				on: false,
				text: error ?? (usable ? what : m.device_retired),
				problem: !!error || !usable
			};
		});
	const all = [...live, ...known];
	return { cards: all.slice(0, MAX_DEVICES), more: Math.max(0, all.length - MAX_DEVICES) };
}
