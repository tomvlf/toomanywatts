<script lang="ts">
	import { locate } from '$lib/composition';
	let status = $state('--');
	async function check() {
		status = 'Locating...';
		const result = await locate();
		status = result.ok ? `${result.value.lat}, ${result.value.lng}` : result.error;
	}
</script>

<h1>Routes</h1>
<p>Check your location once. No track will be saved.</p>
<button onclick={check}>Check GPS</button>
<p role="status">{status}</p>
