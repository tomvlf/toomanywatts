<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { NumberGroup } from './sheet-numbers';
	import { messages } from '../messages';

	/** Every number of the activity, in groups. */
	let { groups }: { groups: readonly NumberGroup[] } = $props();
	const m = messages();
</script>

<h2>{m.all_numbers}</h2>
<div class="groups">
	{#each groups as group (group.name)}
		<section>
			<h3>{group.name}</h3>
			<dl>
				{#each group.rows as [name, value] (name)}
					<div>
						<dt>{name}</dt>
						<dd>{value}</dd>
					</div>
				{/each}
			</dl>
			{#if group.note}<p>{group.note}</p>{/if}
		</section>
	{/each}
</div>

<style>
	.groups {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
		gap: 1.5rem 2.5rem;
	}
	h3 {
		margin: 0 0 0.25rem;
		font-size: 16px;
		font-weight: 600;
	}
	dl {
		margin: 0;
	}
	dl div {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.4rem 0;
		border-top: 1px solid var(--color-border);
	}
	dt {
		color: var(--color-muted);
	}
	dd {
		margin: 0;
	}
	p {
		margin: 0.25rem 0 0;
		color: var(--color-muted);
		font-size: 14px;
	}
</style>
