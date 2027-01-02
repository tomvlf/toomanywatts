<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Shows activities that are stored more than once, each group together, and removes the copy the
athlete picks after a second tap.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDate, formatTime, hours } from '$lib/shared-kernel/format';
	import type { ID, Result } from '$lib/shared-kernel/types';
	import type { DoubleActivity } from '../application/dto';
	import { messages } from './messages';

	/** The page's words. */
	const m = messages();

	let {
		groups,
		href,
		remove
	}: {
		/** The copies, each group together; null while they are read. */
		groups: Result<readonly (readonly DoubleActivity[])[]> | null;
		/** The page of an activity. */
		href: (id: ID) => string;
		/** Removes one activity for good. */
		remove: (id: ID) => Promise<Result<void>>;
	} = $props();

	/** The copy that waits for the second tap. */
	let asking = $state<ID | null>(null);
	/** Whether a copy is being removed. */
	let busy = $state(false);
	/** What went wrong, in words. */
	let error = $state('');

	/** Removes the copy; the list is read again by the page. */
	async function confirm(id: ID) {
		busy = true;
		error = '';
		try {
			const removed = await remove(id);
			if (!removed.ok) error = removed.error;
			asking = null;
		} catch (cause) {
			error = m.couldnt_delete_activity(String(cause));
		} finally {
			busy = false;
		}
	}
	/** What tells one copy from another: start, length, load and GPS. */
	const facts = (copy: DoubleActivity) =>
		[
			formatTime(copy.startedAt),
			hours(copy.minutes),
			`${m.stat_load} ${copy.load === null ? '--' : Math.round(copy.load)}`,
			...(copy.gps ? ['GPS'] : [])
		].join(' · ');
</script>

{#if !groups}
	<p role="status">--</p>
{:else if !groups.ok}
	<p role="alert">{phrase(groups.error)}</p>
{:else if !groups.value.length}
	<p role="status">{m.no_doubles}</p>
{:else}
	{#each groups.value as group (group[0]!.id)}
		<section aria-label={formatDate(group[0]!.startedAt)}>
			<h3>{formatDate(group[0]!.startedAt)}</h3>
			<ul>
				{#each group as copy (copy.id)}
					<li>
						<p>
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the page resolves it -->
							<a href={href(copy.id)}>{copy.name ?? m.activity}</a>
							<span>{facts(copy)}</span>
						</p>
						{#if asking === copy.id}
							<div class="confirm">
								<button
									type="button"
									class="go danger"
									disabled={busy}
									onclick={() => confirm(copy.id)}
								>
									{busy ? m.deleting : m.delete_activity}
								</button>
								<button
									type="button"
									class="go quiet"
									disabled={busy}
									onclick={() => (asking = null)}
								>
									{m.keep_activity}
								</button>
							</div>
						{:else}
							<button
								type="button"
								class="go quiet"
								disabled={busy}
								aria-label="{m.delete}: {copy.name ?? m.activity}, {facts(copy)}"
								onclick={() => (asking = copy.id)}
							>
								{m.delete}
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/each}
{/if}
<p role="alert">{phrase(error)}</p>

<style>
	h3,
	p {
		margin: 0;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1rem;
		padding-block: 0.75rem;
		border-block-end: 1px solid color-mix(in srgb, var(--color-text) 25%, transparent);
	}
	li p {
		display: grid;
		gap: 0.25rem;
		overflow-wrap: anywhere;
	}
	.confirm {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
	.danger {
		border: 2px solid var(--color-danger);
		background: var(--color-surface);
		color: var(--color-danger);
	}
</style>
