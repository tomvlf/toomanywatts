<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { asset } from '$app/paths';
	import type { CreditsDto, DataCredit } from '../application/dto';
	import { messages } from './messages';

	/**
	 * Licenses & credits: the app's own license, the data and code it builds on, and a link to
	 * the full license texts, which the service worker keeps so they also open offline.
	 * External links open in a new tab, so Settings stays where it was.
	 */
	let { credits }: { credits: CreditsDto } = $props();
	/** The active language's words; the layout re-mounts the panel on a switch. */
	const m = messages();
</script>

{#snippet credit(entry: DataCredit)}
	<li>
		<a href={entry.url} target="_blank" rel="external noopener noreferrer">{entry.name}</a>
		<span class="license">{entry.license}</span>
		<span class="holder">© {entry.holder}</span>
		<span class="use">{phrase(entry.use)}</span>
	</li>
{/snippet}

<div class="credits">
	<p>
		<a
			href="https://www.apache.org/licenses/LICENSE-2.0"
			target="_blank"
			rel="external noopener noreferrer"
		>
			Apache 2.0
		</a>
		·
		<a href={credits.app.url} target="_blank" rel="external noopener noreferrer">
			{m.credits_source}
		</a>
		·
		<a href={asset('licenses.txt')} target="_blank" rel="noopener">{m.licenses}</a>
	</p>

	<section aria-labelledby="credits-data-heading">
		<h3 id="credits-data-heading">{m.credits_data}</h3>
		<ul>
			{#each credits.data as entry (entry.name)}{@render credit(entry)}{/each}
		</ul>
	</section>

	<section aria-labelledby="credits-ported-heading">
		<h3 id="credits-ported-heading">{m.credits_ported}</h3>
		<ul>
			{#each credits.ported as entry (entry.name)}{@render credit(entry)}{/each}
		</ul>
	</section>

	<section aria-labelledby="credits-libraries-heading">
		<h3 id="credits-libraries-heading">{m.credits_libraries}</h3>
		<details>
			<summary>{m.credits_packages(credits.libraries.length)}</summary>
			<ul class="libraries">
				{#each credits.libraries as library (library.name)}
					<li>
						<a href={library.url} target="_blank" rel="external noopener noreferrer">
							{library.name}
						</a>
						<span class="license">{library.license}</span>
					</li>
				{/each}
			</ul>
		</details>
	</section>
</div>

<style>
	.credits {
		display: grid;
		gap: 1rem;
		min-width: 0;
	}
	p {
		margin: 0;
	}
	h3 {
		font-size: 1rem;
		margin-block: 0 0.5rem;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.25rem 0.75rem;
		padding-block: 0.5rem;
		border-block-end: 1px solid var(--color-border);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	a {
		display: inline-flex;
		align-items: center;
		min-height: 48px;
	}
	p a {
		display: inline;
		min-height: 0;
	}
	.license {
		font-variant-numeric: tabular-nums;
		color: var(--color-muted);
	}
	.holder {
		color: var(--color-muted);
	}
	.use {
		flex-basis: 100%;
	}
	summary {
		/* Keep display: list-item so the open/closed marker stays visible. */
		padding-block: 0.75rem;
		cursor: pointer;
		color: var(--action);
	}
	.libraries li {
		padding-block: 0;
	}
</style>
