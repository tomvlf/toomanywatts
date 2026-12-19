<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { SPORTS, type SportId } from '$lib/shared-kernel/sports';
	// The owning page decides the initial sport and when it may change; bind IDs, not display labels.
	// A page that can show every sport at once passes the value it uses for that as `all`.
	let {
		value = $bindable(),
		disabled = false,
		all
	}: { value: SportId; disabled?: boolean; all?: string } = $props();
</script>

<label>
	Sport
	<select bind:value {disabled}>
		{#if all !== undefined}<option value={all}>All sports</option>{/if}
		{#each Object.values(SPORTS) as sport (sport.id)}
			<option value={sport.id}>{sport.label}</option>
		{/each}
	</select>
</label>
