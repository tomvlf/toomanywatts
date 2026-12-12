<script lang="ts">
	import DevicePicker from '$lib/contexts/devices/ui/DevicePicker.svelte';
	import { bus } from '$lib/composition';
	import {
		createSnapshot,
		deleteSnapshot,
		exportBackup,
		listSnapshots,
		storageQuota
	} from '$lib/contexts/persistence/module';
	import BackupSettings from '$lib/contexts/persistence/ui/BackupSettings.svelte';
	import SnapshotsSettings from '$lib/contexts/persistence/ui/SnapshotsSettings.svelte';
	import StorageQuota from '$lib/contexts/persistence/ui/StorageQuota.svelte';
</script>

<h1>Settings</h1>
<StorageQuota getQuota={storageQuota()} />
<BackupSettings exportBackup={exportBackup()} />
<SnapshotsSettings
	createSnapshot={createSnapshot(bus)}
	deleteSnapshot={deleteSnapshot()}
	listSnapshots={listSnapshots()}
/>
<label>AI API key <input disabled type="password" placeholder="No provider enabled" /></label>
<DevicePicker />
