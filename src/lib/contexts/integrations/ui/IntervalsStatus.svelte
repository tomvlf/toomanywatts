<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The Intervals.icu link as status rows for the Settings status panel: the connected
athlete, the last background sync and its error, the plan sync, and the history import
with its progress bar — the same status the Intervals.icu panel shows, followed live
while the panel is open.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDate, formatDateTime } from '$lib/shared-kernel/format';
	import type { Result } from '$lib/shared-kernel/types';
	import SettingRow from '$lib/ui/settings/SettingRow.svelte';
	import type {
		ImportStatus,
		IntervalsConnection,
		PlanSyncState,
		SyncStatus
	} from '../application/dto';
	import ImportProgressBar from './ImportProgressBar.svelte';
	import { messages } from './messages';
	import { syncProblem } from './sync-problem';

	let {
		readConnection,
		readSyncStatus,
		readImportStatus,
		readPlanSync
	}: {
		/** Asks which account is connected. */
		readConnection: () => Promise<Result<IntervalsConnection | null>>;
		/** Asks how the last background sync went. */
		readSyncStatus: () => Promise<Result<SyncStatus | null>>;
		/** Asks how far the history import got. */
		readImportStatus: () => Promise<Result<ImportStatus | null>>;
		/** Asks for the last pushed plan revision. */
		readPlanSync: () => Promise<Result<PlanSyncState | null>>;
	} = $props();

	/** The active language's words; the layout re-mounts the panel on a switch. */
	const m = messages();
	/** The connected account; null when there is none. */
	let connection = $state<IntervalsConnection | null>(null);
	/** How the last background sync went. */
	let sync = $state<SyncStatus | null>(null);
	/** How far the history import got. */
	let status = $state<ImportStatus | null>(null);
	/** The last pushed plan revision. */
	let planSync = $state<PlanSyncState | null>(null);
	/** At least two digits. */
	const pad = (n: number) => String(n).padStart(2, '0');
	/** The local day the import span ends. */
	const today = `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}-${pad(new Date().getDate())}`;

	/** Read every row again; followed live while the panel is open. */
	async function refresh() {
		const [linked, synced, imported, planned] = await Promise.all([
			readConnection(),
			readSyncStatus(),
			readImportStatus(),
			readPlanSync()
		]);
		if (linked.ok) connection = linked.value;
		if (synced.ok) sync = synced.value;
		if (imported.ok) status = imported.value;
		if (planned.ok) planSync = planned.value;
	}
	$effect(() => {
		void refresh();
		const timer = setInterval(() => void refresh(), 5_000);
		return () => clearInterval(timer);
	});
</script>

{#if connection}
	<SettingRow label={m.athlete} value="{connection.athleteName ?? '--'} ({connection.athleteId})" />
	<SettingRow
		label={m.synced}
		value={sync?.lastOkAt ? formatDateTime(sync.lastOkAt, 'day') : '--'}
	/>
	<SettingRow
		label={m.plan_synced}
		value={planSync && !planSync.unfinished
			? m.plan_synced_value(formatDate(planSync.syncedAt), planSync.revision)
			: '--'}
	/>
	{#if sync?.lastError}<p role="alert">{phrase(syncProblem(sync.lastError))}</p>{/if}
	{#if status}
		<SettingRow
			label={m.import_history}
			value={status.through
				? `${formatDate(status.from)} – ${formatDate(status.through)}`
				: m.from_since(formatDate(status.from))}
		/>
		<ImportProgressBar {status} {today} />
	{/if}
{:else}
	<SettingRow label="Intervals.icu" value={m.not_connected} />
{/if}
