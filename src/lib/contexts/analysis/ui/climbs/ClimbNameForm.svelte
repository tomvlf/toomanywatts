<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type { ClimbNameSource } from '$lib/contexts/analysis/application/dto';

	/**
	 * "Name this climb": give a local hill that no catalog knows a name of the athlete's
	 * own. Catalog names are not overridden here. Saving reruns named matching on every
	 * ride in the background, so the name reaches every ascent; nothing leaves the device.
	 */
	let {
		name,
		nameSource,
		maxLength,
		save,
		remove
	}: {
		/** The name now. */
		name: string;
		/** Where the name comes from. */
		nameSource: ClimbNameSource;
		/** The most letters a name may have. */
		maxLength: number;
		/** Saves the name. */
		save: (name: string) => Promise<Result<unknown>>;
		/** Takes the athlete's own name away. */
		remove: () => Promise<Result<unknown>>;
	} = $props();

	/** Whether the athlete gave this name. */
	const own = $derived(nameSource === 'athlete');
	// Follows the saved name; typing overrides it until the name changes again.
	let draft = $derived(own ? name : '');
	/** True while the name is being saved; the buttons are then off. */
	let saving = $state(false);
	/** What went wrong, in words. */
	let errorMessage = $state('');
	/** What went well, in words. */
	let successMessage = $state('');

	/** Saves or removes the name, and tells how it went. */
	async function run(action: () => Promise<Result<unknown>>, done: string) {
		if (saving) return;
		saving = true;
		errorMessage = successMessage = '';
		const result = await action();
		saving = false;
		if (!result.ok) {
			errorMessage = `Couldn’t save the name. ${result.error}`;
			return;
		}
		successMessage = done;
	}

	/** Saves the name that was typed. */
	function submit(event: SubmitEvent) {
		event.preventDefault();
		void run(() => save(draft), 'Name saved. Your rides are matched again in the background.');
	}
</script>

{#if nameSource !== 'catalog'}
	<section class="climb-name" aria-labelledby="climb-name-heading">
		<h2 id="climb-name-heading">{own ? 'Your name for this climb' : 'Name this climb'}</h2>
		<form onsubmit={submit}>
			<label for="climb-name-input">Climb name</label>
			<div class="row">
				<input
					id="climb-name-input"
					type="text"
					autocomplete="off"
					required
					maxlength={maxLength}
					bind:value={draft}
				/>
				<button type="submit" disabled={saving || !draft.trim() || (own && draft.trim() === name)}>
					{saving ? 'Saving...' : own ? 'Rename' : 'Save name'}
				</button>
				{#if own}
					<button
						type="button"
						class="secondary"
						disabled={saving}
						onclick={() => run(remove, 'Name removed.')}
					>
						Remove name
					</button>
				{/if}
			</div>
		</form>
		{#if errorMessage}<p role="alert">{errorMessage}</p>{/if}
		{#if successMessage}<p role="status" aria-live="polite">{successMessage}</p>{/if}
	</section>
{/if}

<style>
	.climb-name {
		margin-top: 1.5rem;
		padding-top: 1.25rem;
		border-top: 1px solid var(--color-rule);
	}
	.climb-name p {
		max-width: 62ch;
	}
	label {
		display: block;
		font-weight: 650;
		margin-bottom: 0.35rem;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	input {
		flex: 1 1 14rem;
		min-height: 3rem;
		font-size: 1rem;
	}
	button {
		min-height: 3rem;
	}
</style>
