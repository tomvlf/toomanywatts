<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Sheet from '$lib/ui/Sheet.svelte';

	/**
	 * A pill that opens more about the activity over the page. The content is made on the first
	 * opening and kept, so tables and charts cost nothing until someone asks for them.
	 */
	let {
		label,
		large = false,
		children
	}: { label: string; large?: boolean; children: Snippet } = $props();

	/** Whether it is open. */
	let open = $state(false);
	/** Whether it was ever open; from then on the content is kept. */
	let opened = $state(false);
</script>

<button
	type="button"
	class="pill"
	aria-haspopup="dialog"
	onclick={() => {
		opened = true;
		open = true;
	}}
>
	{label}
</button>
<Sheet title={label} {large} bind:open>
	{#if opened}{@render children()}{/if}
</Sheet>
