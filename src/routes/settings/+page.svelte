<script lang="ts">
	import DevicePicker from '$lib/contexts/devices/ui/DevicePicker.svelte';
	import { storageQuota } from '$lib/contexts/persistence/module';
	import StorageQuota from '$lib/contexts/persistence/ui/StorageQuota.svelte';
</script>

<h1>Settings</h1>
<StorageQuota getQuota={storageQuota()} />
<label>AI API key <input disabled type="password" placeholder="No provider enabled" /></label>
<DevicePicker />
