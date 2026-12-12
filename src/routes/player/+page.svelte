<script lang="ts">
	import { reading } from '$lib/shared-kernel/units';
</script>

<h1>Ride cockpit</h1>
<p>Power: {reading(null, 'W')} / Cadence: {reading(null, 'rpm')}</p>
<h2>Live map</h2>
<p>Tracking and trainer control are not available yet.</p>
