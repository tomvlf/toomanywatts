<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { restoreToken } from '../application/dto';
	import type { SnapshotInfo } from '../application/dto';
	import type { CreateSnapshot } from '../application/use-cases/CreateSnapshot';
	import type { DeleteSnapshot } from '../application/use-cases/DeleteSnapshot';
	import type { ListSnapshots } from '../application/use-cases/ListSnapshots';
	import type { RestoreSnapshot } from '../application/use-cases/RestoreSnapshot';

	let {
		createSnapshot,
		deleteSnapshot,
		listSnapshots,
		restoreSnapshot
	}: {
		createSnapshot: ReturnType<typeof CreateSnapshot>;
		deleteSnapshot: ReturnType<typeof DeleteSnapshot>;
		listSnapshots: ReturnType<typeof ListSnapshots>;
		restoreSnapshot: ReturnType<typeof RestoreSnapshot>;
	} = $props();
	let busy = $state(false);
	let createButton: HTMLButtonElement;
	let confirmInput = $state<HTMLInputElement>();
	// Hold only the displayed metadata; the store re-reads and verifies the copy by ID.
	let selected = $state<SnapshotInfo>();
	let confirmation = $state('');
	// Undefined means not yet loaded, distinct from a successful empty history.
	let snapshots = $state<SnapshotInfo[]>();
	let status = $state('');
	let error = $state('');
	const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

	/** Reload history on mount or after a write and dismiss selections lost to deletion or pruning. */
	async function refresh() {
		const result = await listSnapshots();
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
		status = 'Creating snapshot...';
		error = '';
		const result = await createSnapshot();
		status = result.ok ? 'Recovery snapshot saved on this device.' : '';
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
		busy = true;
		error = '';
		status = 'Checking snapshot...';
		const result = await restoreSnapshot(selected.id, confirmation);
		status = result.ok
			? `Snapshot restored: ${result.value.records} data records. A new recovery snapshot was saved.`
			: '';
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
		status = 'Deleting snapshot...';
		error = '';
		const result = await deleteSnapshot(id);
		status = result.ok ? 'Recovery snapshot deleted.' : '';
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
	<h2 id="snapshots-heading">Recovery snapshots</h2>
	<p>Keep an on-device recovery copy. Only the 10 most recent snapshots are retained.</p>
	<button bind:this={createButton} type="button" onclick={create} disabled={busy}>
		Create snapshot
	</button>
	<p role="status">{status}</p>
	{#if error}<p role="alert">{error}</p>{/if}
	{#if snapshots?.length}
		<ul>
			{#each snapshots as snapshot (snapshot.id)}
				<li>
					<time datetime={snapshot.at}>{date.format(new Date(snapshot.at))}</time> —
					{snapshot.reason}, {snapshot.sizeBytes.toLocaleString()} bytes
					<div class="actions">
						<button type="button" onclick={() => select(snapshot)} disabled={busy}>
							Restore snapshot
						</button>
						<button type="button" onclick={() => remove(snapshot.id)} disabled={busy}>
							Delete snapshot
						</button>
					</div>
				</li>
			{/each}
		</ul>
	{:else if snapshots}
		<p>No recovery snapshots yet.</p>
	{/if}
	{#if selected}
		<form onsubmit={restore}>
			<h3>Restore this snapshot</h3>
			<p id="snapshot-warning">
				Replace the current data with the recovery snapshot from
				<time datetime={selected.at}>{date.format(new Date(selected.at))}</time>.
			</p>
			<label>
				Type {restoreToken} to restore a snapshot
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
				<button type="submit" disabled={busy}>Restore selected snapshot</button>
				<button type="button" onclick={cancel} disabled={busy}>Cancel restore</button>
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
