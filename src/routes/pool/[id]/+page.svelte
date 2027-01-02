<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
A swim to read at the pool. It records nothing: it keeps your place for today and lets you type the swim
in afterwards.
-->
<script lang="ts">
	import { libraryName } from '$lib/shared-kernel/library-name';
	import { phrase } from '$lib/ui/phrases';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { application } from '$lib/composition';
	import { screenWake, type ScreenWakeHold } from '$lib/composition/screen-wake';
	import TypedSwimSheet from '$lib/contexts/analysis/ui/TypedSwimSheet.svelte';
	import { setRideFocus } from '$lib/contexts/app-shell/ui/ride-focus.svelte';
	import type { WorkoutDto } from '$lib/contexts/workouts/application/dto';
	import { messages } from '$lib/contexts/workouts/ui/messages';
	import PoolCard from '$lib/contexts/workouts/ui/pool/PoolCard.svelte';
	import { poolLanes, poolMetres, poolSize } from '$lib/contexts/workouts/ui/pool/pool-lanes';
	import type { HomePerson } from '$lib/ui/art/home.js';
	import { togglePoolWake } from '../wake';

	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();
	/** The workout in the address. */
	const id = $derived(page.params.id ?? '');
	/** The swim; null until it is read. */
	let workout = $state.raw<WorkoutDto | null>(null);
	/** Why it cannot be shown, in words. */
	let failure = $state('');
	/** What went wrong while it was shown, in words. */
	let problem = $state('');
	/** The swimmer's threshold pace, in seconds per kilometre; null when it is not known. */
	let pace = $state<number | null>(null);
	/** The step that is next. */
	let now = $state(0);
	/** The figure: the man until the page reads a choice made before. */
	let who = $state<HomePerson>('man');
	/** Keeps the screen on; null when the phone may sleep. */
	let hold = $state.raw<ScreenWakeHold | null>(null);
	/** Whether the panel to type the swim in is open. */
	let typing = $state(false);
	/** The planned session this swim is; null when it was opened from the library. */
	const planned = $derived(
		(page.state.plannedSession as { planId: string; plannedSessionId: string } | undefined) ?? null
	);

	/** Reads the swim, your place in it and your threshold pace. */
	async function load(wanted: string) {
		const app = await application();
		const opened = await app.get(wanted);
		if (!opened.ok) throw new Error(opened.error);
		if (opened.value.sport !== 'swim') throw new Error(m.pool_swim_only);
		const thresholds = await app.readCurrentThresholds('swim');
		const place = app.poolProgress.read(wanted, opened.value.steps.length);
		const body = app.bodyChoice.read();
		return () => {
			pace = thresholds.ok ? (thresholds.value.thresholds.paceSeconds ?? null) : null;
			now = place.ok ? place.value : 0;
			problem = place.ok ? '' : place.error;
			if (body.ok && body.value) who = body.value;
			workout = opened.value;
		};
	}
	$effect(() => {
		let active = true;
		workout = null;
		failure = '';
		load(id).then(
			(show) => active && show(),
			(cause: unknown) =>
				active && (failure = cause instanceof Error ? cause.message : String(cause))
		);
		return () => {
			active = false;
		};
	});
	onMount(() => {
		setRideFocus(true);
		return () => {
			setRideFocus(false);
			hold?.release();
		};
	});

	/** Goes to a step and remembers it for today. */
	async function pick(at: number) {
		now = at;
		const kept = (await application()).poolProgress.write(id, at, workout!.steps.length);
		problem = kept.ok ? '' : kept.error;
	}

	/** Keeps the screen on, or lets it go off again. */
	async function wake() {
		problem = '';
		const held = await togglePoolWake(hold, screenWake(), (message) => (problem = message));
		if (held.ok) hold = held.value;
		else problem = held.error;
	}

	/** Leaves for the page before, or for the workout when there is none. */
	async function close() {
		if (window.navigation?.canGoBack) history.back();
		else await goto(resolve('/workout/[id]', { id }));
	}

	/** After typing: back to the day when it was planned, else to the swim itself. */
	async function saved(swim: Readonly<{ id: string }>) {
		(await application()).poolProgress.clear(id);
		await goto(planned ? resolve('/') : resolve('/activity/[id]', { id: swim.id }), {
			replaceState: true
		});
	}
</script>

{#if workout}
	<PoolCard
		name={libraryName(workout.id, workout.name)}
		size={poolSize(workout)}
		lanes={poolLanes(workout, pace)}
		{now}
		{who}
		awake={hold !== null}
		{problem}
		back={resolve('/workout/[id]', { id })}
		onpick={pick}
		onawake={wake}
		ontype={() => (typing = true)}
		onclose={close}
	/>
	<TypedSwimSheet
		bind:open={typing}
		metres={poolMetres(workout.steps)}
		seconds={workout.minutes === null ? null : workout.minutes * 60}
		{planned}
		onsaved={saved}
	/>
{:else if failure}
	<p role="alert">{phrase(failure)}</p>
	<p><a href={resolve('/workout/[id]', { id })}>{m.close}</a></p>
{:else}
	<p role="status">{m.opening}</p>
{/if}
