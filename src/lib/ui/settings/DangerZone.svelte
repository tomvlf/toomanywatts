<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import SettingSection from './SettingSection.svelte';

	/**
	 * The last Settings card, set apart from every preference. It never hides its actions;
	 * each action inside brings its own typed confirmation, so nothing here is one click.
	 */
	let { id = 'danger', children }: { id?: string; children: Snippet } = $props();
</script>

<SettingSection {id} title="Danger zone" tone="danger">
	{@render children()}
</SettingSection>
