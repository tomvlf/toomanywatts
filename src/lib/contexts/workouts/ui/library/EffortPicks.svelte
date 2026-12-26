<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Four buttons, from easy to all out, each with its own small landscape.
-->
<script lang="ts">
	import { paint } from '$lib/ui/poster/shapes';
	import { FEELS, type Feel } from '../../application/dto';
	import EffortScene from './EffortScene.svelte';
	import { sceneColors } from './scenes';

	/** The Library's four efforts as pictures, each a way in. */
	let { pick }: { pick: (feel: Feel) => void } = $props();
</script>

<div class="picks">
	{#each FEELS as { id, label } (id)}
		<button
			type="button"
			style:background={paint(sceneColors(id).ground3)}
			onclick={() => pick(id)}
		>
			<EffortScene feel={id} />
			{label}
		</button>
	{/each}
</div>

<style>
	.picks {
		flex: 1;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--picks-gap, 8px);
		min-height: var(--picks-height, 84px);
	}
	button {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		display: grid;
		align-items: end;
		justify-items: center;
		min-width: 0;
		padding: 0 0 var(--picks-foot, 6px);
		border: 0;
		border-radius: 16px;
		color: var(--poster-paper);
		font-size: var(--picks-text, 0.9375rem);
		font-weight: 650;
	}
	button:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
</style>
