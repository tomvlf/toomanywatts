<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The button "Connect a device", with what went wrong and what to do about it below.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { settled } from '$lib/shared-kernel/types';
	import { devices } from '$lib/composition';
	import { afterRefusal, anyPickerReason, pickerCancelled } from './permission-copy';
	import { messages } from './messages';

	/**
	 * The one Connect button: opens a single browser picker for every supported device (only from
	 * this click), and the app detects the type. Failures keep the browser's words plus a next step.
	 */
	let { onchange = () => {} }: { onchange?: () => void } = $props();
	/** The active language's words; the layout re-mounts this panel on a switch. */
	const m = messages();
	/** A unique name, to tie the button to its explanation for screen readers. */
	const id = $props.id();
	/** True while the browser's list is open; the button is then off. */
	let busy = $state(false);
	/** What happened, in words. */
	let message = $state('');
	/** What to try next after a failure; null when there is nothing to add. */
	let help = $state<string | null>(null);
	/** Whether this browser can use Bluetooth at all. */
	const bluetoothAvailable =
		typeof navigator !== 'undefined' &&
		!!(navigator as Navigator & { bluetooth?: unknown }).bluetooth;

	/** Open the browser's list and connect what the rider picks. Closing the list is not an error. */
	async function connect() {
		busy = true;
		message = '';
		help = null;
		message = m.waiting_picker;
		const result = await settled(async () => (await devices()).connectAny());
		if (result.ok) message = m.connected(result.value.device?.name ?? m.the_device);
		else if (pickerCancelled(result.error)) message = '';
		else {
			message = result.error;
			help = afterRefusal(result.error);
		}
		busy = false;
		onchange();
	}
</script>

<div class="connect-any">
	<button type="button" onclick={connect} disabled={busy} aria-describedby="{id}-reason">
		{m.connect_device}
	</button>
	<!-- Why the picker opens, said before it opens (DESIGN.md rule 5). -->
	<p id="{id}-reason" class="reason">{anyPickerReason(bluetoothAvailable)}</p>
	<p role="status">{phrase(message)}</p>
	{#if help}<p class="help">{help}</p>{/if}
</div>

<style>
	button {
		min-height: 48px;
		font-weight: 600;
	}
	.reason,
	.help {
		margin: 0.25rem 0;
		color: var(--color-muted);
	}
</style>
