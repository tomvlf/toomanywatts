<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import ChatPanel from '$lib/contexts/ai-chat/ui/ChatPanel.svelte';
	import { page } from '$app/state';
	// A workout fragment is a selection hint only; the panel receives no workout data or attachment.
	import { send } from '$lib/composition';
</script>

<h1>Chat</h1>
{#if page.url.hash.startsWith('#workoutId=')}<p>
		Workout selected. Attachments are not enabled yet.
	</p>{/if}
<ChatPanel {send} />
