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
	// A backup restore can replace snapshot metadata. Remount the list so old snapshot
	// selections and confirmations cannot carry over to the newly restored data.
	let restoreRevision = $state(0);

	/**
	 * Import one Strava archive or activity file. Composition is awaited first so the
	 * terrain pipeline already listens for the TrackSaved events an import can publish.
	 */
	async function importActivities(source: ImportSource): Promise<Result<ImportSummary>> {
		await application();
		return (await outdoor()).importStravaArchive({ source });
	}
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
{/key}
<StravaImport {importActivities} />
<BasemapSettings readBasemap={basemap()} chooseBasemap={chooseBasemap()} />
<EraseSettings eraseAllData={eraseAllData()} />
<label>AI API key <input disabled type="password" placeholder="No provider enabled" /></label>
<DevicePicker />
