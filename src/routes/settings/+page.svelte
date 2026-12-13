<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import DevicePicker from '$lib/contexts/devices/ui/DevicePicker.svelte';
	import { application, bus, outdoor } from '$lib/composition';
	import type { ImportSource, ImportSummary } from '$lib/contexts/outdoor/application/dto';
	import type { Result } from '$lib/shared-kernel/types';
	import {
		createSnapshot,
		deleteSnapshot,
		eraseAllData,
		exportBackup,
		importBackup,
		listSnapshots,
		restoreSnapshot,
		storageQuota
	} from '$lib/contexts/persistence/module';
	import BackupSettings from '$lib/contexts/persistence/ui/BackupSettings.svelte';
	import EraseSettings from '$lib/contexts/persistence/ui/EraseSettings.svelte';
	import SnapshotsSettings from '$lib/contexts/persistence/ui/SnapshotsSettings.svelte';
	import StorageQuota from '$lib/contexts/persistence/ui/StorageQuota.svelte';
	import StravaImport from '$lib/contexts/app-shell/ui/StravaImport.svelte';
	import BasemapSettings from '$lib/contexts/app-shell/ui/BasemapSettings.svelte';
	import { basemap, chooseBasemap } from '$lib/contexts/app-shell/module';
	import ThresholdHistory from '$lib/contexts/analysis/ui/ThresholdHistory.svelte';
	import AnalysisQueueStatus from '$lib/contexts/analysis/ui/AnalysisQueueStatus.svelte';
	import type { ThresholdEntryInput } from '$lib/contexts/analysis/application/dto';
	import type { ID } from '$lib/shared-kernel/types';
	// A backup restore can replace snapshot metadata and thresholds. Remount both so old
	// selections and confirmations cannot carry over to the newly restored data.
	let restoreRevision = $state(0);

	/**
	 * Import one Strava archive or activity file. Composition is awaited first so the
	 * background analysis already listens for the import events and holds during it.
	 */
	async function importActivities(source: ImportSource): Promise<Result<ImportSummary>> {
		await application();
		return (await outdoor()).importStravaArchive({ source });
	}

	/** Thresholds are dated from Settings only; the cockpit's per-session values never edit them. */
	const thresholds = {
		today: new Date().toISOString().slice(0, 10),
		history: async (sport: string) => (await application()).readThresholdHistory(sport),
		record: async (input: ThresholdEntryInput) => (await application()).recordThresholdEntry(input),
		remove: async (id: ID) => (await application()).removeThresholdEntry(id)
	};
</script>

<h1>Settings</h1>
<StorageQuota getQuota={storageQuota()} />
<BackupSettings
	exportBackup={exportBackup()}
	importBackup={importBackup()}
	onRestored={() => restoreRevision++}
/>
{#key restoreRevision}
	<SnapshotsSettings
		createSnapshot={createSnapshot(bus)}
		deleteSnapshot={deleteSnapshot()}
		listSnapshots={listSnapshots()}
		restoreSnapshot={restoreSnapshot()}
	/>
	<ThresholdHistory {...thresholds} />
{/key}
<StravaImport {importActivities} />
<AnalysisQueueStatus
	status={async () => (await application()).analysisStatus()}
	retry={async () => (await application()).retryFailedAnalysis()}
/>
<BasemapSettings readBasemap={basemap()} chooseBasemap={chooseBasemap()} />
<EraseSettings eraseAllData={eraseAllData()} />
<label>AI API key <input disabled type="password" placeholder="No provider enabled" /></label>
<DevicePicker />
