<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The panel of Settings with the recovery copies.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { settled } from '$lib/shared-kernel/types';
	import { formatDateTime } from '$lib/shared-kernel/format';
	import { onMount, tick } from 'svelte';
	import { restoreToken } from '../application/dto';
	import type { SnapshotInfo } from '../application/dto';
	import type { CreateSnapshot } from '../application/use-cases/CreateSnapshot';
	import type { DeleteSnapshot } from '../application/use-cases/DeleteSnapshot';
	import type { ListSnapshots } from '../application/use-cases/ListSnapshots';
	import type { RestoreSnapshot } from '../application/use-cases/RestoreSnapshot';
	import { messages } from './messages';

	/** What the page gives this component. */
	let {
		createSnapshot,
		deleteSnapshot,
		listSnapshots,
		restoreSnapshot
	}: {
		/** Makes a copy. */
		createSnapshot: ReturnType<typeof CreateSnapshot>;
		/** Deletes a copy. */
		deleteSnapshot: ReturnType<typeof DeleteSnapshot>;
		/** Lists the copies. */
		listSnapshots: ReturnType<typeof ListSnapshots>;
		/** Puts a copy back. */
		restoreSnapshot: ReturnType<typeof RestoreSnapshot>;
	} = $props();
	/** The active language's words; the layout re-mounts this panel on a switch. */
	const m = messages();

	/** True while an action runs; the buttons are then off. */
	let busy = $state(false);
	/** The button "Create" on screen. */
	let createButton: HTMLButtonElement;
	/** The field for the typed word on screen. */
	let confirmInput = $state<HTMLInputElement>();
	// Hold only the displayed metadata; the store re-reads and verifies the copy by ID.
	let selected = $state<SnapshotInfo>();
	/** The word the athlete typed. */
	let confirmation = $state('');
	// Undefined means not yet loaded, distinct from a successful empty history.
	let snapshots = $state<SnapshotInfo[]>();
	/** What happened, in words. */
	let status = $state('');
	/** What went wrong, in words. */
	let error = $state('');

	/** Reload history on mount or after a write and dismiss selections lost to deletion or pruning. */
	async function refresh() {
		const result = await settled(() => listSnapshots());
		if (result.ok) {
			snapshots = result.value;
			if (selected && !snapshots.some(({ id }) => id === selected?.id)) selected = undefined;
		} else error = result.error;
	}
	onMount(() => {
		void refresh();
	});

	/** Refresh after a successful manual save because retention may also remove an older copy. */
	async function create() {
		busy = true;
		status = m.creating_snapshot;
		error = '';
		const result = await settled(() => createSnapshot());
		status = result.ok ? m.snapshot_saved : '';
		if (result.ok) await refresh();
		else error = result.error;
		busy = false;
	}

	/** Require fresh confirmation for each selection and focus its input once Svelte renders it. */
	async function select(item: SnapshotInfo) {
		selected = item;
		confirmation = '';
		error = '';
		await tick();
		confirmInput?.focus();
	}

	/**
	 * Recover the selected ID with typed confirmation. On success, refresh the new
	 * checkpoint list and return focus to a stable control after the form disappears.
	 */
	async function restore(event: SubmitEvent) {
		event.preventDefault();
		if (!selected) return;
		const { id } = selected;
		busy = true;
		error = '';
		status = m.checking_snapshot;
		const result = await settled(() => restoreSnapshot(id, confirmation));
		status = result.ok ? m.snapshot_restored(result.value.records) : '';
		if (result.ok) {
			selected = undefined;
			confirmation = '';
			await refresh();
		} else error = result.error;
		busy = false;
		if (result.ok) {
			await tick();
			createButton.focus();
		}
	}

	/** Discard the pending confirmation without touching storage and restore keyboard focus. */
	async function cancel() {
		selected = undefined;
		confirmation = '';
		error = '';
		await tick();
		createButton.focus();
	}

	/** Remove a local copy and move focus off its disappearing action only after success. */
	async function remove(id: string) {
		busy = true;
		status = m.deleting_snapshot;
		error = '';
		const result = await settled(() => deleteSnapshot(id));
		status = result.ok ? m.snapshot_deleted : '';
		if (result.ok) await refresh();
		else error = result.error;
		busy = false;
		if (result.ok) {
			await tick();
			createButton.focus();
		}
	}
</script>

<section aria-labelledby="snapshots-heading">
	<h2 id="snapshots-heading">{m.snapshots_heading}</h2>
	<button bind:this={createButton} type="button" onclick={create} disabled={busy}>
		{m.create}
	</button>
	<p role="status">{status}</p>
	{#if error}<p role="alert">{phrase(error)}</p>{/if}
	{#if snapshots?.length}
		<ul>
			{#each snapshots as snapshot (snapshot.id)}
				<li>
					<time datetime={snapshot.at}>{formatDateTime(Date.parse(snapshot.at))}</time> —
					{m.snapshot_reason[snapshot.reason]}
					<div class="actions">
						<button type="button" onclick={() => select(snapshot)} disabled={busy}>
							{m.restore}
						</button>
						<button type="button" onclick={() => remove(snapshot.id)} disabled={busy}>
							{m.delete}
						</button>
					</div>
				</li>
			{/each}
		</ul>
	{:else if snapshots}
		<p>--</p>
	{/if}
	{#if selected}
		<form onsubmit={restore}>
			<h3>{m.restore_heading}</h3>
			<p id="snapshot-warning">{m.replaces_with(formatDateTime(Date.parse(selected.at)))}</p>
			<label>
				{m.type_to_confirm(restoreToken)}
				<input
					bind:this={confirmInput}
					bind:value={confirmation}
					aria-describedby="snapshot-warning"
					autocomplete="off"
					spellcheck="false"
					disabled={busy}
				/>
			</label>
			<div class="actions">
				<button type="submit" disabled={busy}>{m.restore_now}</button>
				<button type="button" onclick={cancel} disabled={busy}>{m.cancel}</button>
			</div>
		</form>
	{/if}
</section>

<style>
	section {
		margin-block-end: 1rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-block: 0.5rem;
	}
	input {
		display: block;
	}
	button,
	input {
		min-height: 44px;
	}
	button:disabled {
		opacity: 0.75;
		cursor: wait;
	}
</style>
