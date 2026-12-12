<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { SPORTS, type SportId } from '$lib/shared-kernel/sports';
	// The owning page decides the initial sport and when it may change; bind IDs, not display labels.
	let { value = $bindable(), disabled = false }: { value: SportId; disabled?: boolean } = $props();
</script>

<label>
	Sport
	<select bind:value {disabled}>
		{#each Object.values(SPORTS) as sport (sport.id)}
			<option value={sport.id}>{sport.label}</option>
		{/each}
	</select>
</label>
