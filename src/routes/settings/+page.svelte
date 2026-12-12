<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import DevicePicker from '$lib/contexts/devices/ui/DevicePicker.svelte';
	import { bus } from '$lib/composition';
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
	// A backup restore can replace snapshot metadata. Remount the list so old snapshot
	// selections and confirmations cannot carry over to the newly restored data.
	let restoreRevision = $state(0);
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
<EraseSettings eraseAllData={eraseAllData()} />
<label>AI API key <input disabled type="password" placeholder="No provider enabled" /></label>
<DevicePicker />
