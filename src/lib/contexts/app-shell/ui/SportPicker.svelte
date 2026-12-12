<script lang="ts">
	import { SPORTS, type SportId } from '$lib/shared-kernel/sports';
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
