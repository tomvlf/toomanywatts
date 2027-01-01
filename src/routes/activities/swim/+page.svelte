<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
A form for recording a swim by hand, optionally linked to a planned session.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { application } from '$lib/composition';
	import { messages } from '$lib/contexts/analysis/ui/messages';

	const m = messages();
	let date = $state('');
	let time = $state('');
	let distance = $state(1000);
	let duration = $state(30);
	let rpe = $state('');
	let busy = $state(false);
	let error = $state('');

	onMount(() => {
		const now = new Date();
		date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
		time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
	});

	/** Validate and save the entered swim, then open its activity page. */
	async function save() {
		error = '';
		busy = true;
		try {
			const planned = page.state.plannedSession as
				{ planId?: string; plannedSessionId?: string } | undefined;
			const result = await (
				await application()
			).addTypedSwim({
				recordedAt: new Date(`${date}T${time}:00`).getTime(),
				distanceM: distance,
				durationSeconds: Math.round(duration * 60),
				sessionRpe: rpe === '' ? null : Number(rpe),
				...(planned?.planId && planned.plannedSessionId
					? { planId: planned.planId, plannedSessionId: planned.plannedSessionId }
					: {})
			});
			if (!result.ok) {
				error = result.error;
				return;
			}
			await goto(resolve('/activity/[id]', { id: result.value.id }));
		} catch (cause) {
			error = String(cause);
		} finally {
			busy = false;
		}
	}
</script>

<main>
	<a href={resolve('/activities')}>← {m.activities}</a>
	<h1>{m.typed_swim}</h1>
	<form
		onsubmit={(event) => {
			event.preventDefault();
			void save();
		}}
	>
		<label>
			<span>{m.stat_date}</span>
			<input type="date" bind:value={date} required />
		</label>
		<label>
			<span>{m.stat_time}</span>
			<input type="time" bind:value={time} required />
		</label>
		<label>
			<span>{m.distance_metres}</span>
			<input type="number" min="1" step="1" bind:value={distance} required />
		</label>
		<label>
			<span>{m.duration_minutes}</span>
			<input type="number" min="0.1" step="0.1" bind:value={duration} required />
		</label>
		<label>
			<span>{m.session_effort}</span>
			<select bind:value={rpe}>
				<option value="">{m.optional}</option>
				{#each Array.from({ length: 11 }, (_, value) => value) as value (value)}
					<option value={String(value)}>{value}</option>
				{/each}
			</select>
		</label>
		<p>{m.typed_swim_load_help}</p>
		{#if error}<p role="alert">{error}</p>{/if}
		<button type="submit" disabled={busy}>{m.save}</button>
	</form>
</main>

<style>
	main {
		max-width: 36rem;
		margin: 0 auto;
		padding: 1rem;
	}
	form,
	label {
		display: grid;
		gap: 0.5rem;
	}
	form {
		gap: 1rem;
	}
	input,
	select,
	button {
		min-height: 44px;
		font: inherit;
	}
	button {
		cursor: pointer;
	}
</style>
