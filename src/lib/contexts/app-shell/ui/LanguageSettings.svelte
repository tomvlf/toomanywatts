<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import type { Result } from '$lib/shared-kernel/types';
	import type { LanguageChoice, LanguageDto } from '../application/dto';
	import { languageFor } from '../application/queries/language';
	import { applyLanguageChoice } from './language-dom';
	import { LANGUAGE_NAMES, LANGUAGE_OPTIONS } from './language-names';
	import { messages } from './messages';

	/**
	 * Language chooser: one radio per language, each named in its own tongue, plus the browser
	 * default. The choice applies at once and stays on this device; the layout re-mounts the
	 * page in the new words, and this panel reopens from the address.
	 */
	let {
		readLanguage,
		chooseLanguage,
		apply = applyLanguageChoice
	}: {
		/** Reads the choice made earlier. */
		readLanguage: () => Result<LanguageDto>;
		/** Saves a new choice. */
		chooseLanguage: (choice: LanguageChoice) => Result<LanguageDto>;
		/** Speaks the chosen language at once. */
		apply?: (choice: LanguageChoice) => unknown;
	} = $props();

	/** The active language's words; the layout re-mounts this panel on a switch. */
	const m = messages();
	// localStorage is synchronous, so the stored choice is read once while mounting.
	// svelte-ignore state_referenced_locally
	const found = readLanguage();
	/** The language in use. */
	let choice = $state<LanguageChoice>(found.ok ? found.value.choice : 'system');
	/** What went wrong, in words; empty when nothing did. */
	let error = $state(found.ok ? '' : found.error);
	/** The name of the language the app speaks now, for the status line. */
	const spoken = $derived(
		LANGUAGE_NAMES[languageFor(choice, globalThis.navigator?.languages ?? [])]
	);

	/** Save the picked language and speak it at once. */
	function choose(event: Event & { currentTarget: HTMLInputElement }) {
		const chosen = chooseLanguage(event.currentTarget.value as LanguageChoice);
		if (chosen.ok) {
			choice = chosen.value.choice;
			apply(choice);
			error = '';
		} else {
			// The browser already moved the mark; put it back on the choice that still holds.
			const field = event.currentTarget.closest('fieldset');
			for (const radio of field?.querySelectorAll('input') ?? [])
				radio.checked = radio.value === choice;
			error = chosen.error;
		}
	}
</script>

<section aria-labelledby="language-heading">
	<h2 id="language-heading">{m.language_title}</h2>
	<fieldset aria-labelledby="language-heading">
		{#each LANGUAGE_OPTIONS as value (value)}
			<label class="option">
				<input
					type="radio"
					name="language"
					{value}
					checked={choice === value}
					disabled={!found.ok}
					onchange={choose}
				/>
				{value === 'system' ? m.language_system : LANGUAGE_NAMES[value]}
			</label>
		{/each}
	</fieldset>
	<p role="status">{m.language_status(spoken)}</p>
	<p role="alert">{phrase(error)}</p>
</section>

<style>
	section {
		margin-block-end: 1rem;
	}
	fieldset {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 10.5rem), 1fr));
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.option {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 44px;
		padding: 0.5rem;
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		background: var(--color-surface);
		font-weight: 650;
		cursor: pointer;
	}
	.option:has(input:checked) {
		border-color: var(--action);
		box-shadow: 0 0 0 1px var(--action);
	}
	.option:has(input:focus-visible) {
		outline: 4px solid var(--color-focus);
		outline-offset: 2px;
	}
	input {
		width: 1.25rem;
		height: 1.25rem;
		margin: 0;
		padding: 0;
		accent-color: var(--action);
	}
</style>
