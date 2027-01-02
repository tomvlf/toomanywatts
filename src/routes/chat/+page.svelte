<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { ai, application, bus, rideInProgress, ridesSettled } from '$lib/composition';
	import AiSettings from '$lib/contexts/ai-chat/ui/AiSettings.svelte';
	import ChatIcon from '$lib/contexts/ai-chat/ui/ChatIcon.svelte';
	import ChatPage, { type Blocked } from '$lib/contexts/ai-chat/ui/ChatPage.svelte';
	import { messages } from '$lib/contexts/ai-chat/ui/messages';
	import {
		localDay,
		type ActivityListItemDto
	} from '$lib/contexts/analysis/application/queries/activity-calendar';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import {
		shiftDay,
		type PlanCalendarDto
	} from '$lib/contexts/coaching/application/queries/plan-calendar';
	import { longestDay, weekBars } from '$lib/contexts/coaching/application/queries/week-bars';
	import WeekBars from '$lib/contexts/coaching/ui/road/WeekBars.svelte';
	import { hours } from '$lib/shared-kernel/format';
	import { chatStarters, chatThings } from './starters';
	import { session, type Picture } from './session';

	/**
	 * Chat: reads the plan and the last activities on this device for its opening questions and the
	 * week beside it. Nothing of that is sent until the athlete asks something.
	 */
	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();

	let calendar = $state.raw<PlanCalendarDto | null>(null);
	/** The activities the athlete can ask about. */
	let activities = $state.raw<readonly ActivityListItemDto[]>([]);
	/** Today. */
	let day = $state(localDay(Date.now()));
	/** Why nothing can be asked now; null when it can. */
	let blocked = $state<Blocked>(null);
	/** What went wrong, in words. */
	let failure = $state('');
	/** Whether the page can be shown. */
	let ready = $state(false);

	/** What a question can be about. */
	const things = $derived(chatThings(calendar, activities, day));
	/** The questions on an empty chat. */
	const starters = $derived(chatStarters(calendar, things));
	/** This week as bars; null without a plan. */
	const week = $derived.by(() => {
		const current = calendar?.weeks.find((item) => item.days.some((one) => one.today));
		return calendar && current ? weekBars(current, calendar.today) : null;
	});

	/** Checks whether a question can be asked now. */
	async function check() {
		// A fresh page load has not heard any ride broadcast; wait for the first lock query.
		await ridesSettled;
		if (rideInProgress()) return void (blocked = 'riding');
		const connection = (await ai()).connection();
		if (!connection.ok) failure = connection.error;
		blocked =
			connection.ok && !connection.value
				? 'connect'
				: navigator.onLine === false
					? 'offline'
					: null;
	}

	/** Counts the reads, so a slow one cannot replace a newer one. */
	let reads = 0;
	/** Reads the plan and the activities on this device. */
	async function read() {
		const ticket = ++reads;
		day = localDay(Date.now());
		const app = await application();
		const [plan, done] = await Promise.all([
			app.planCalendar(shiftDay(day, -1), shiftDay(day, 7)),
			app.activities()
		]);
		if (ticket !== reads) return;
		failure = [plan, done].flatMap((item) => (item.ok ? [] : item.error)).join(' ');
		calendar = plan.ok ? plan.value : null;
		activities = done.ok ? done.value : [];
	}

	onMount(() => {
		setBleed(true);
		/** Checks and reads everything again. */
		const refresh = () =>
			void Promise.all([check(), read()])
				.catch((cause) => (failure = m.couldnt_open_data(String(cause))))
				.finally(() => (ready = true));
		/** Checks only whether a question can be asked. */
		const look = () => void check().catch(() => {});
		refresh();
		addEventListener('online', look);
		addEventListener('offline', look);
		const stops = [
			bus.on('PlanRevised', refresh),
			bus.on('PlanGenerated', refresh),
			bus.on('PlanReplanned', refresh),
			bus.on('AnalysisQueueDrained', refresh),
			bus.on('RideStarted', look),
			bus.on('RideEnded', look)
		];
		return () => {
			setBleed(false);
			removeEventListener('online', look);
			removeEventListener('offline', look);
			for (const stop of stops) stop();
		};
	});
</script>

{#if failure}<p role="alert">{phrase(failure)}</p>{/if}
{#if ready}
	<ChatPage
		{session}
		back={resolve('/coach')}
		{blocked}
		{starters}
		{things}
		onretry={() => void check()}
	>
		{#snippet connect(done)}
			<AiSettings
				readConnection={async () => (await ai()).connection()}
				connect={async (key, model) => (await ai()).connect(key, model)}
				chooseModel={async (model) => (await ai()).chooseModel(model)}
				disconnect={async () => (await ai()).disconnect()}
				listModels={async (key) => (await ai()).listModels(key)}
				onconnect={() => void check().then(done)}
			/>
		{/snippet}

		{#snippet change(picture: Picture, now: boolean)}
			{#if picture.kind === 'revise'}
				{#each picture.weeks.slice(0, 2) as item (item.name)}
					{#if picture.weeks.length > 1 || item.name !== m.this_week}
						<p class="name">{item.name}</p>
					{/if}
					<WeekBars week={now ? item.now : item.then} top={picture.top} label={item.name} />
				{/each}
				{#if !now}
					<p class="does">{picture.summary}</p>
					{#each picture.warnings as warning (warning)}
						<p class="check warn"><ChatIcon name="warn" size={20} />{warning}</p>
					{:else}
						<p class="check"><ChatIcon name="check" size={20} width={3} />{m.fits_rules}</p>
					{/each}
				{/if}
			{:else}
				<p class="plan">{picture.name}</p>
				<p>{picture.line}</p>
				{#if picture.replaces && !now}
					<p class="check warn"><ChatIcon name="warn" size={20} />{m.takes_place}</p>
				{/if}
			{/if}
		{/snippet}

		{#snippet made(picture: Picture)}
			{#if picture.kind === 'create'}<a href={resolve('/coach')}>{m.open_coach}</a>{/if}
		{/snippet}

		{#snippet side(open: Picture | null)}
			{const then = $derived(open?.kind === 'revise' ? open.weeks[0] : null)}
			{const shown = $derived(then?.then ?? week)}
			{#if shown}
				<h2 class="total">{hours(shown.minutes)}</h2>
				<p class="when">
					{then
						? then.name === m.this_week
							? m.if_say_yes
							: m.say_yes_named(then.name)
						: m.this_week}
				</p>
				<div class="big">
					<WeekBars
						week={shown}
						top={open?.kind === 'revise' ? open.top : longestDay([shown])}
						label={m.your_week}
					/>
				</div>
			{/if}
		{/snippet}
	</ChatPage>
{:else}
	<h1 class="visually-hidden">{m.chat_title}</h1>
	<p role="status">{m.loading}</p>
{/if}

<style>
	p,
	h2 {
		margin: 0;
	}
	.name {
		margin-bottom: 0.4rem;
		font-weight: 650;
	}
	.name:not(:first-child) {
		margin-top: 1rem;
	}
	.does {
		margin-top: 0.9rem;
		font-weight: 600;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin-top: 0.5rem;
		font-size: 0.9375rem;
		font-weight: 600;
	}
	.check :global(svg) {
		flex: none;
		color: var(--color-ok);
	}
	.warn :global(svg) {
		color: var(--color-warn);
	}
	.plan {
		font-size: 1.5rem;
		font-weight: 750;
		line-height: 1.15;
	}
	.total {
		font-size: 3.4rem;
		font-weight: 800;
		line-height: 1.06;
	}
	.when {
		margin-top: 0.4rem;
		font-size: 1.125rem;
		font-weight: 550;
	}
	.big {
		flex: 1;
		display: grid;
		min-height: 12rem;
		margin-top: 1.5rem;
		--bars-height: 100%;
		--bars-gap: 10px;
		--bars-radius: 14px;
		--bars-text: 1.0625rem;
	}
</style>
