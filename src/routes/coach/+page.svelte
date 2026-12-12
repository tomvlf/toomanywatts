<script lang="ts">
	import ChatPanel from '$lib/contexts/ai-chat/ui/ChatPanel.svelte';
	import { send } from '$lib/composition';
</script>

<h1>Coach</h1>
<p>Rule-based plans are not available yet. Coaching is not medical advice.</p>
<ChatPanel {send} />
