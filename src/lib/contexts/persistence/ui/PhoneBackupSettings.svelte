<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The switch for Android's own backup, in the Backups panel of the Android app. A copy that came along
from another phone is offered here first.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { settled } from '$lib/shared-kernel/types';
	import { onMount } from 'svelte';
	import { formatDateTime } from '$lib/shared-kernel/format';
	import { restoreToken, type PhoneBackupStatus } from '../application/dto';
	import type { PhoneBackup } from '../application/use-cases/KeepPhoneBackup';
	import { bytes } from './bytes';
	import { messages } from './messages';

	/** What the page gives this component. */
	let {
		phoneBackup,
		onRestored
	}: {
		/** The actions around Android's own backup. */
		phoneBackup: PhoneBackup;
		/** Runs after a restore, so the page can read everything again. */
		onRestored: () => void;
	} = $props();
	/** The active language's words; the layout re-mounts this panel on a switch. */
	const m = messages();

	/** How it stands; null while it is read. */
	let now = $state<PhoneBackupStatus | null>(null);
	/** True while something is being saved, restored or deleted. */
	let busy = $state(false);
	/** Whether the delete button waits for its second tap. */
	let asking = $state(false);
	/** The word the athlete typed. */
	let confirmation = $state('');
	/** What happened, in words. */
	let done = $state('');
	/** What went wrong, in words. */
	let error = $state('');

	/** Read how it stands now. */
	async function read() {
		const status = await phoneBackup.status();
		if (status.ok) now = status.value;
		else error = status.error;
	}
	onMount(() => void read());

	/** Run one action and show what is really there afterwards. */
	async function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>) {
		busy = true;
		error = done = '';
		const result = await settled(() => action());
		await read();
		if (!result.ok) error = result.error;
		asking = busy = false;
	}
	/** Switch it on or off. */
	const toggle = (event: Event & { currentTarget: HTMLInputElement }) =>
		run(event.currentTarget.checked ? phoneBackup.turnOn : phoneBackup.turnOff);
	/** Restore the copy from the other phone after the typed word. */
	function restore(event: SubmitEvent) {
		event.preventDefault();
		void run(async () => {
			const result = await phoneBackup.restore(confirmation);
			if (!result.ok) return result;
			done = m.backup_restored(result.value.records, result.value.snapshots);
			confirmation = '';
			onRestored();
			return result;
		});
	}
	/** The date and size of the copy. */
	const copy = $derived(
		now?.copy && m.phone_copy(formatDateTime(now.copy.at), bytes(now.copy.bytes))
	);
</script>

<section aria-labelledby="phone-backup-heading">
	<h2 id="phone-backup-heading">{m.phone_heading}</h2>
	{#if now?.state === 'found'}
		<p>{m.phone_found} {copy}</p>
		<p id="phone-restore-warning">{m.backup_warning}</p>
		<form onsubmit={restore}>
			<label>
				{m.type_to_confirm(restoreToken)}
				<input
					bind:value={confirmation}
					aria-describedby="phone-restore-warning"
					autocomplete="off"
					spellcheck="false"
					disabled={busy}
				/>
			</label>
			<button type="submit" disabled={busy}>{m.phone_restore}</button>
		</form>
		<button
			type="button"
			disabled={busy}
			onclick={() => (asking ? void run(phoneBackup.turnOff) : (asking = true))}
		>
			{asking ? m.phone_delete_sure : m.phone_delete}
		</button>
	{:else}
		<p id="phone-disclosure">{m.phone_disclosure}</p>
		<label class="switch">
			<input
				type="checkbox"
				checked={now?.state === 'on'}
				disabled={!now || busy}
				aria-describedby="phone-disclosure"
				onchange={toggle}
			/>
			{m.phone_toggle}
		</label>
		{#if !busy && copy}<p>{copy}</p>{/if}
		{#if now?.tooLarge}<p>{m.phone_too_large}</p>{/if}
	{/if}
	<p role="status">{busy ? m.phone_busy : done}</p>
	{#if error}<p role="alert">{phrase(error)}</p>{/if}
</section>

<style>
	section {
		margin-block-end: 1.5rem;
	}
	form {
		display: grid;
		gap: 0.5rem;
		justify-items: start;
		margin-block-end: 0.5rem;
	}
	form input {
		display: block;
	}
	button,
	form input {
		min-height: 44px;
	}
	.switch {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 44px;
	}
	.switch input {
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
	}
</style>
