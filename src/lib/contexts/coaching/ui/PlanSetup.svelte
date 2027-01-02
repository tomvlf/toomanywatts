<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { flushSync, onMount, tick, untrack, type Snippet } from 'svelte';
	import { addDaysToCalendarDay, epochToCalendarDay } from '$lib/shared-kernel/calendar-core';
	import type { SportId } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import {
		type GeneratePlanInput,
		type GoalPlanFormInput,
		type GoalPlanPreview,
		type GoalRoute,
		type GoalTemplate,
		type MissingForRoute,
		type PlanDto,
		type PlanningEvidence,
		type PlanPreviewDto,
		type RouteEstimate
	} from '../application/dto';
	import { planningEvidenceFor } from '../application/queries/planning-history';
	import { setupSeason } from '../application/queries/setup-season';
	import { EstimateCapacity } from '../application/use-cases/EstimateCapacity';
	import DayLimits from './DayLimits.svelte';
	import LongestDay from './LongestDay.svelte';
	import MonthPicker from './MonthPicker.svelte';
	import PlanOptions from './PlanOptions.svelte';
	import SeasonDetails from './SeasonDetails.svelte';
	import WeekPicker from './WeekPicker.svelte';
	import { formatDate, formatKm, formatNumber, hours } from '$lib/shared-kernel/format';
	import Sheet from '$lib/ui/Sheet.svelte';
	import { planSportOptions } from './plan-sports';
	import PosterScene from './posters/PosterScene.svelte';
	import PosterTile from './posters/PosterTile.svelte';
	import { posterFor, posterGoals, tone, type PosterGoal } from './posters/poster';
	import { paint } from '$lib/ui/poster/shapes';
	import { WEEK, weekDays } from './weekdays';
	import { messages } from './messages';

	/**
	 * Plan setup as a poster you climb: pick a goal, pick its day, pick your days. The tapped
	 * poster becomes the landscape and the season its front hill, redrawn from the planner on
	 * every answer; nothing is saved until Create plan. The goal decides the planner: an event is
	 * planned toward what its template asks for, getting fitter within the minutes of each day.
	 * On a wide screen all three answers stay in reach at once.
	 */
	let {
		create,
		preview,
		createGoal,
		previewGoal,
		goalTemplates,
		estimateRoute,
		saveRider,
		routes,
		route = null,
		history = null,
		current = null,
		suggested = [],
		who = 'man'
	}: {
		/** Save a plan without an event. */
		create: (input: GeneratePlanInput) => Promise<Result<void>>;
		/** The season these answers would generate, from the same planner; nothing is saved. */
		preview: (input: GeneratePlanInput) => Promise<Result<PlanPreviewDto>>;
		/** Save a plan for an event. */
		createGoal: (input: GoalPlanFormInput) => Promise<Result<string>>;
		/** The goal plan these answers would give; nothing is saved. */
		previewGoal: (input: GoalPlanFormInput) => Promise<Result<GoalPlanPreview>>;
		/** Owner-approved goal templates; each one has a poster. */
		goalTemplates: readonly GoalTemplate[];
		/** How long one of the athlete's own routes takes them, and what it asks. */
		estimateRoute: (id: string) => Promise<Result<RouteEstimate>>;
		/** Save the FTP or weight that an estimate still needs, from today on. */
		saveRider: (field: MissingForRoute, value: number) => Promise<Result<unknown>>;
		/** The list of the athlete's routes, from the page: it belongs to another part of the app. */
		routes: Snippet<[{ chosen: string | null; busy: boolean; pick: (id: string) => void }]>;
		/** The route another page asked to make a goal of. */
		route?: string | null;
		/** Every sport's saved history for this page; composition re-reads it when generating. */
		history?: readonly PlanningEvidence[] | null;
		/** Set to change a saved plan: the setup starts from it and the new plan replaces it. */
		current?: PlanDto | null;
		/** Training days read from recent history; a first plan starts from them. */
		suggested?: GeneratePlanInput['availability'];
		/** Man or woman, as chosen on the Athlete page. */
		who?: 'man' | 'woman';
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** The three questions. */
	type Step = 'goal' | 'date' | 'days';
	/** How far the sheet lies over the picture, in pixels. */
	const SHEET_OVERLAP = 26;
	/** Hours at which a plan without an event fills the scene; a bigger week raises the scale. */
	const FITNESS_SCALE = 300;
	/** Where the calendar opens: about a season away. */
	const SEASON_DAYS = 84;

	// Offered from the sport registry: a sport added later appears with no change here.
	const sportOptions = planSportOptions();
	/** All goals with their posters. */
	const goals = $derived(posterGoals(goalTemplates));

	// Read once: the page rebuilds the setup when the saved plan changes.
	const saved = untrack(() => current);
	/** The time zone the days belong to. */
	const zone = saved?.timeZone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
	/** The moment the page opened. */
	const now = Date.now();
	/** The poster of the saved plan. */
	const savedPoster = untrack(() =>
		!saved
			? undefined
			: saved.planningMode === 'goal-directed'
				? posterFor(goals, saved.goalTemplateId ?? '')
				: goals.find((item) => item.id === 'fitness')
	);

	/** The unique name of the chosen goal; null before the first choice. */
	let goalId = $state<string | null>(savedPoster?.id ?? null);
	/** The chosen goal. */
	const goal = $derived(goals.find((item) => item.id === goalId) ?? null);
	/** Whether the athlete wants a good time. */
	let fast = $state(!!saved && savedPoster?.faster?.id === saved.goalTemplateId);
	/** Whether the goal is a road of the athlete's own. */
	const ownRoad = $derived(goal?.id === 'gpx-route');
	/** That road, as it was estimated last; a saved plan starts with its frozen copy. */
	let road = $state.raw<GoalRoute | null>(saved?.goalRoute ?? null);
	/** The planner's name for the chosen event and its sport; empty for training without an event. */
	const template = $derived<Pick<GoalTemplate, 'id' | 'sport'> | null | undefined>(
		ownRoad ? { id: 'gpx-route', sport: 'ride' } : goal && ((fast && goal.faster) || goal.template)
	);

	// An event is planned in the athlete's local calendar, a plan without one in the season
	// planner's UTC calendar. A change starts tomorrow, so today's session, done or not, stays
	// with the saved plan.
	const firstDay = $derived(
		addDaysToCalendarDay(epochToCalendarDay(now, template ? zone : 'UTC'), saved ? 1 : 0)
	);
	/** The first day the athlete chose; empty for the usual one. */
	let startChosen = $state('');
	/** The first day of the plan. */
	const start = $derived(startChosen || firstDay);
	/** The day of the goal; empty before it is chosen. */
	let date = $state(untrack(() => (saved && saved.goal.date > firstDay ? saved.goal.date : '')));
	/** The name the athlete gave the goal. */
	let name = $state(saved?.goal.name ?? '');
	/** The name that is saved. */
	const planName = $derived(name.trim() || (ownRoad && road?.name) || (goal?.name ?? ''));

	/** The training days that are already known. */
	const known = untrack(() => (saved?.availability.length ? saved.availability : suggested));
	/** The training days to start from. */
	const usualDays = saved?.goalDays ?? known;
	/** The chosen days; 0 is Sunday. */
	let days = $state<number[]>(
		usualDays.length ? [...new Set(usualDays.map((day) => day.weekday))] : [2, 4, 6]
	);
	/** The most minutes for each day. */
	let minutes = $state<Record<number, number | null>>(
		Object.fromEntries(
			WEEK.map(({ weekday }) => [
				weekday,
				known.find((day) => day.weekday === weekday)?.minutes ?? 60
			])
		)
	);
	/** The sport for each day. */
	let sports = $state<Record<number, SportId>>(
		Object.fromEntries(
			WEEK.map(({ weekday }) => [
				weekday,
				known.find((day) => day.weekday === weekday)?.sport ?? sportOptions[0]!.value
			])
		)
	);
	/** The chosen days in the order of the week. */
	const chosenDays = $derived(weekDays().filter((day) => days.includes(day.weekday)));
	/** The day the saved plan marked as the one that can be the longest, when it has one. */
	const savedLongest = untrack(() =>
		saved
			? (saved.availability.find((day) => day.longest) ??
				saved.goalDays?.find((day) => day.longest))
			: undefined
	);
	/** The day that can be the longest; null when the coach decides. */
	let longest = $state<number | null>(savedLongest?.weekday ?? null);

	// An important goal unless the athlete says otherwise.
	let priority = $state<GeneratePlanInput['goal']['priority']>(saved?.goal.priority ?? 'B');
	/** The chosen days with their minutes, sport and longest-day mark. */
	const availability = $derived(
		chosenDays.map(({ weekday }) => ({
			weekday,
			minutes: minutes[weekday] ?? 0,
			sport: sports[weekday]!,
			...(weekday === longest && { longest: true })
		}))
	);
	// Each chosen sport is planned from its own history, never another sport's.
	const chosenSports = $derived(
		sportOptions.filter((option) => availability.some((day) => day.sport === option.value))
	);
	// Until the athlete picks one, run-only plans are pyramidal: mostly easy running with a
	// moderate share of threshold work, the most common distribution in distance runners.
	let shapeChosen = $state<GeneratePlanInput['periodization'] | null>(
		saved && saved.planningMode !== 'goal-directed' ? saved.periodization : null
	);
	/** How the season builds up. */
	const periodization = $derived(
		shapeChosen ??
			(chosenSports.length > 0 && chosenSports.every((option) => option.value === 'run')
				? 'pyramidal'
				: 'linear')
	);
	/** What the athlete did lately in each chosen sport. */
	const recent = $derived(
		chosenSports.map((option) => ({
			noun: option.noun,
			minutes: history
				? (planningEvidenceFor(history, option.value, option.method)?.recentWeeklyMinutes ?? null)
				: null
		}))
	);
	// Each day's minutes are a maximum, so the week's ceiling is their total.
	const most = $derived(availability.reduce((sum, day) => sum + day.minutes, 0));

	/** What is still missing or wrong in the answers, in the words the athlete sees. */
	const missing = $derived.by(() => {
		if (ownRoad && !road) return m.pick_route;
		if (!date) return m.pick_date;
		if (date <= start) return m.date_after_start;
		if (!days.length) return m.pick_training_day;
		if (template) return '';
		const off = availability.find(
			(day) => !Number.isInteger(day.minutes) || day.minutes < 1 || day.minutes > 1440
		);
		if (off)
			return m.minutes_range(weekDays().find((day) => day.weekday === off.weekday)?.label ?? '');
		const capacity = EstimateCapacity({
			effort: null,
			ramp: null,
			volume: {
				requestedMinutes: most,
				availableMinutes: most,
				// One unknown sport makes the average unknown rather than understated.
				recentWeeklyMinutes: recent.every((item) => item.minutes !== null)
					? recent.reduce((sum, item) => sum + item.minutes!, 0)
					: null
			}
		});
		return capacity.ok ? '' : capacity.error;
	});

	/** The request for an event; the goal's days carry no sport, so the template's applies. */
	const eventRequest = (goalName: string): GoalPlanFormInput => ({
		goalName,
		templateId: template!.id,
		...(ownRoad && road && { route: road }),
		goal: { sport: template!.sport },
		startDate: start,
		goalDate: date,
		timeZone: zone,
		days: chosenDays.map(({ weekday }) => ({
			weekday,
			...(weekday === longest && { longest: true })
		})),
		...(saved && { replaces: saved.id })
	});

	/**
	 * The request without an event. Its evidence is the no-history placeholder for the first
	 * chosen sport: composition replaces it with saved history, one entry per sport. The goal and
	 * dates identify the plan without randomness; a change, which may repeat the same goal and
	 * start, adds the time it was saved.
	 */
	function fitnessRequest(goalName: string, at?: number): GeneratePlanInput {
		const base = `${chosenSports.map((item) => item.value).join('+')}:${start}:${date}:${encodeURIComponent(goalName)}`;
		const id = saved && at !== undefined ? `${base}:${at}` : base;
		const primary = chosenSports[0]!;
		return {
			id,
			goal: { id: `${id}-goal`, name: goalName, date, priority },
			startDate: start,
			availability,
			periodization,
			...(saved && { replaces: saved.id }),
			evidence: {
				sport: primary.value,
				loadMethod: primary.method,
				asOf: null,
				sufficiency: 'missing',
				ftpWatts: null,
				recentWeeklyMinutes: null,
				recentWeeklyTss: null,
				longestSessionMinutes: null
			}
		};
	}

	/** The answer of one of the two planners. */
	type Planned =
		| Readonly<{ event: true; value: GoalPlanPreview }>
		| Readonly<{ event: false; value: PlanPreviewDto }>;
	/** The season these answers would give; null when there is none. */
	let planned = $state.raw<Planned | null>(null);
	/** Why there is no season to show, in words. */
	let previewError = $state('');
	/** True while a season is worked out. */
	let updating = $state(false);
	/** Counts the questions, so an old answer can be left out. */
	let previews = 0;
	/** One preview of the current answers, or null while something is missing. */
	const ask = $derived.by((): (() => Promise<Result<Planned>>) | null => {
		if (!goal || missing) return null;
		// The name changes nothing about the season, so typing it asks for no new preview.
		if (template) {
			const input = eventRequest('Goal');
			return async () => {
				const result = await previewGoal(input);
				return result.ok ? { ok: true, value: { event: true, value: result.value } } : result;
			};
		}
		const input = fitnessRequest('Goal');
		return async () => {
			const result = await preview(input);
			return result.ok ? { ok: true, value: { event: false, value: result.value } } : result;
		};
	});
	// Ask shortly after the answers settle; an older, slower preview never wins.
	$effect(() => {
		const run = ask;
		const ticket = ++previews;
		previewError = '';
		updating = !!run;
		if (!run) {
			planned = null;
			return;
		}
		const timer = setTimeout(async () => {
			let failure = '';
			let next: Planned | null = null;
			try {
				const result = await run();
				if (result.ok) next = result.value;
				else failure = result.error;
			} catch (cause) {
				failure = String(cause);
			}
			if (ticket !== previews) return;
			planned = next;
			previewError = failure;
			updating = false;
		}, 250);
		return () => clearTimeout(timer);
	});

	/** The season in the form the picture needs. */
	const season = $derived(
		!planned
			? null
			: planned.event
				? setupSeason(planned.value.weeks, {
						weeklyMinutes: planned.value.assessment.required.weeklyMinutes,
						longestMinutes: planned.value.assessment.required.longestSessionMinutes
					})
				: setupSeason(planned.value.weeks)
	);
	/** The minutes a week at the top of the picture. */
	const full = $derived(
		Math.max(season?.peak?.minutes ?? 0, season?.required?.weeklyMinutes ?? FITNESS_SCALE)
	);
	/** What a session is called: "ride", "run" or "session". */
	const session = $derived(template ? m.noun(template.sport) : m.noun('session'));
	/** "6 h 58", or "6 h 58 of 9 h" when the goal asks for more than the plan reaches. */
	const reach = (value: number, wanted: number | null | undefined) =>
		wanted != null && value < wanted ? m.of_hours(hours(value), hours(wanted)) : hours(value);

	/** What these answers lead to, in one line under the week. */
	const outcome = $derived.by(() => {
		if (missing) return missing;
		if (!season) return m.planning;
		if (!season.peak || season.longestMinutes === null) return m.no_workout_fits;
		const { peak, longestMinutes, required, emptyDays } = season;
		return [
			m.biggest_week_reach(reach(peak.minutes, required?.weeklyMinutes)),
			m.longest_session_reach(session, reach(longestMinutes, required?.longestMinutes)),
			...(emptyDays ? [m.days_stay_empty(emptyDays, session)] : [])
		].join(' ');
	});

	/** A goal plan that climbs faster than a season plan may; it stays the athlete's choice. */
	const growth = $derived(
		planned?.event && !missing
			? planned.value.appliedRules.find((rule) => rule.id === 'goal-growth-fast')?.explanation
			: undefined
	);

	/** The question that is open. */
	let step = $state<Step>(untrack(() => (!savedPoster ? 'goal' : date ? 'days' : 'date')));
	/** The poster that is about to become the scene, or was it a moment ago. */
	let morphing = $state<string | null>(null);
	/** This setup on the page. */
	let root = $state<HTMLElement>();
	/** The sheet with options. */
	let options = $state<PlanOptions>();
	/** The height of the heading, in pixels. */
	let head = $state(0);

	/** A color of the chosen poster. */
	const goalOf = (item: PosterGoal | null, role: string) =>
		item ? paint(tone(item.art, role)) : undefined;

	/**
	 * Open a step. Where its question was hidden before, there is room for one at a time: the
	 * focus moves to it, and the scene to the top so the whole answer fits below.
	 */
	async function show(next: Step) {
		/** The part of the page that belongs to the next step. */
		const section = () => root?.querySelector<HTMLElement>(`[data-section="${next}"]`);
		const hidden = !section()?.offsetParent;
		step = next;
		await tick();
		if (!hidden) return;
		section()?.querySelector('h3')?.focus({ preventScroll: true });
		if (root && (next !== 'goal' || root.getBoundingClientRect().top < 0)) root.scrollIntoView();
	}

	/** Let the poster grow into the scene, or back, where the browser can and motion is welcome. */
	function morph(change: () => Promise<void>, before: string | null, after: string | null) {
		if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
			void change();
			return;
		}
		flushSync(() => (morphing = before));
		const transition = document.startViewTransition(async () => {
			morphing = after;
			await change();
		});
		// A skipped transition still made the change; only its animation is missing.
		transition.ready.catch(() => {});
		void transition.finished.finally(() => (morphing = null));
	}

	/** Whether the sheet with the athlete's routes is open. */
	let choosing = $state(false);
	/** The route that is being estimated; null when none is. */
	let estimating = $state<string | null>(null);
	/** Why a route cannot be the goal, in words. */
	let routeError = $state('');
	/** What the athlete has to enter before a route can be estimated. */
	let lacks = $state.raw<RouteEstimate['missing']>([]);

	/** The route that waits for those answers. */
	let waiting = '';
	/** The question about them, as the title of the sheet. */
	const lacksTitle = $derived(
		lacks.length > 1 ? m.ask_weight_ftp : lacks[0] === 'ftp' ? m.ask_ftp : m.ask_weight
	);
	/** Save the answers, then estimate the same route again. */
	async function know(event: SubmitEvent) {
		event.preventDefault();
		const answers = new FormData(event.currentTarget as HTMLFormElement);
		routeError = '';
		for (const field of lacks) {
			try {
				const result = await saveRider(field, Number(answers.get(field)));
				if (!result.ok) return void (routeError = result.error);
			} catch (cause) {
				return void (routeError = m.cannot_save(String(cause)));
			}
		}
		await pickRoute(waiting);
	}

	/** Estimate a route; null when it cannot be the goal, and then the sheet says why. */
	async function estimate(id: string): Promise<GoalRoute | null> {
		estimating = id;
		routeError = '';
		lacks = [];
		try {
			const result = await estimateRoute(id);
			// A later choice replaces this one.
			if (estimating !== id) return null;
			if (!result.ok) routeError = result.error;
			else if (result.value.goal) return result.value.goal;
			else {
				lacks = result.value.missing;
				waiting = id;
			}
		} catch (cause) {
			routeError = m.cannot_estimate(String(cause));
		} finally {
			if (estimating === id) estimating = null;
		}
		return null;
	}
	/** Make a route the goal, then ask the next question. */
	async function pickRoute(id: string) {
		const next = await estimate(id);
		if (!next) return;
		road = next;
		choosing = false;
		// Without its sheet the poster can grow into the scene.
		await tick();
		choose(
			goals.find((item) => item.id === 'gpx-route')!,
			true
		);
	}
	onMount(() => {
		if (route) {
			choosing = true;
			void pickRoute(route);
		} else if (saved?.goalRoute) {
			// Fitter or heavier than when the plan was made: the same road now takes another time. When it
			// cannot be estimated, for example because the route is gone, the saved numbers stay.
			void estimate(saved.goalRoute.routeId).then((again) => {
				// Another road is being chosen by now: what went wrong is about that one.
				if (choosing || estimating) return;
				if (again && ownRoad) road = again;
				routeError = '';
				lacks = [];
			});
		}
	});

	/** Chooses a goal and opens the next question. A road of one's own first asks which one. */
	function choose(item: PosterGoal, picked = false) {
		if (item.id === 'gpx-route' && !picked) {
			routeError = '';
			lacks = [];
			choosing = true;
			return;
		}
		const next: Step = date ? 'days' : 'date';
		/** Saves the choice and shows the next question. */
		const apply = async () => {
			if (item.id !== goalId) {
				goalId = item.id;
				fast = false;
				// A name belongs to the goal it was given to.
				name = '';
				planned = null;
			}
			await show(next);
		};
		if (step === 'goal') morph(apply, item.id, null);
		else void apply();
	}
	/** Chooses the day of the goal and opens the last question. */
	function pickDate(day: string) {
		date = day;
		void show('days');
	}
	/** Goes back one question. */
	function back() {
		if (step === 'days') void show('date');
		else morph(() => show('goal'), null, goalId);
	}
	/** Adds or takes away a training day; a day taken away can no longer be the longest. */
	const toggle = (weekday: number) => {
		days = days.includes(weekday) ? days.filter((day) => day !== weekday) : [...days, weekday];
		if (longest !== null && !days.includes(longest)) longest = null;
	};

	/** True while the plan is saved. */
	let saving = $state(false);
	/** What went wrong, in words. */
	let error = $state('');
	$effect(() => {
		// An answer changed: the last failure no longer describes this plan.
		void ask;
		untrack(() => (error = ''));
	});
	/** Saves the plan. */
	async function submit() {
		if (saving || !goal || missing) return;
		saving = true;
		error = '';
		try {
			const result = template
				? await createGoal(eventRequest(planName))
				: await create(fitnessRequest(planName, Date.now()));
			if (!result.ok) error = result.error;
		} catch (cause) {
			error = m.save_failed(String(cause));
		} finally {
			saving = false;
		}
	}

	/** A date in a few letters, such as "12 Feb". */
	const shortDate = (day: string) => formatDate(day, 'day');
</script>

<div
	class="setup"
	data-step={step}
	bind:this={root}
	style:--sky={goalOf(goal, 'sky')}
	style:--on-sky={goalOf(goal, 'ink')}
>
	<div class="card">
		{#if goal && step !== 'goal'}
			<div class="scene" style:view-transition-name={morphing ? null : 'setup-poster'}>
				<PosterScene art={goal.art} {season} {full} title={head} overlap={SHEET_OVERLAP} {who} />
				<div class="head" bind:clientHeight={head}>
					<div class="bar">
						<button
							type="button"
							class="icon back"
							aria-label={step === 'days' ? m.back_to_date : m.back_to_goals}
							onclick={back}
						>
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
						</button>
						{#if date && step === 'days'}
							<button
								type="button"
								class="said"
								aria-label={m.change_date_aria(shortDate(date))}
								onclick={() => void show('date')}
							>
								{shortDate(date)}
							</button>
						{/if}
						<button
							type="button"
							class="icon more"
							aria-label={m.options}
							aria-haspopup="dialog"
							onclick={() => options?.open()}
						>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle
									cx="9"
									cy="17"
									r="2"
								/>
							</svg>
						</button>
					</div>
					<p class="name" style:--letters={planName.length}>{planName}</p>
					{#if ownRoad && road}
						<p class="road">
							<span>{m.road_facts(formatKm(road.lengthM), formatNumber(road.climbedM))}</span>
							<span>{m.about_hours(hours(road.estimatedMinutes))}</span>
						</p>
					{/if}
				</div>
			</div>
		{/if}

		<div class="sheet">
			<section data-section="goal" aria-labelledby="setup-goal">
				<h3 id="setup-goal" tabindex="-1">{m.where_headed}</h3>
				<div class="wall" style:--columns={Math.ceil(goals.length / 2)}>
					{#each goals as item (item.id)}
						<PosterTile
							art={item.art}
							{who}
							name={item.name}
							note={item.size}
							pressed={item.id === goalId}
							disabled={saving}
							transition={morphing === item.id ? 'setup-poster' : null}
							onclick={() => choose(item)}
						/>
					{/each}
				</div>
			</section>

			{#if goal}
				<section data-section="date" aria-labelledby="setup-date">
					<h3 id="setup-date" tabindex="-1">{template ? m.when_is_it : m.until_when}</h3>
					<MonthPicker
						value={date || null}
						min={addDaysToCalendarDay(start, 1)}
						start={addDaysToCalendarDay(start, SEASON_DAYS)}
						label={m.goal_date}
						pick={pickDate}
					/>
				</section>

				<section data-section="days" aria-labelledby="setup-days">
					<h3 id="setup-days" tabindex="-1">{m.which_days}</h3>
					<fieldset disabled={saving}>
						<WeekPicker chosen={days} planned={season?.days ?? []} {toggle} />
						{#if days.length}
							<LongestDay chosen={days} bind:longest />
						{/if}
						{#if !template && days.length}
							<DayLimits chosen={days} sports={sportOptions} bind:minutes bind:sport={sports} />
						{/if}
					</fieldset>
					<div class="end">
						{#if error || previewError}
							<p role="alert">{phrase(error || previewError)}</p>
						{:else}
							<p role="status" aria-busy={updating}>
								{outcome}
							</p>
							{#if growth}<p class="growth" role="status">{phrase(growth)}</p>{/if}
						{/if}
						<button
							type="button"
							class="go"
							disabled={saving || !!missing}
							onclick={() => void submit()}
						>
							{#if saving}{m.saving}{:else}{saved ? m.change_plan : m.create_plan}{/if}
						</button>
					</div>
				</section>
			{/if}
		</div>
	</div>

	{#if season && planned && step !== 'goal'}
		<SeasonDetails
			{season}
			confidence={planned.event ? planned.value.assessment.confidence : planned.value.confidence}
			assessment={planned.event ? planned.value.assessment : null}
			most={planned.event ? null : most}
			recent={planned.event ? [] : recent}
			notes={planned.event
				? planned.value.appliedRules.filter((rule) => rule.id === 'goal-calendar-gap')
				: planned.value.notes}
		/>
	{/if}

	<Sheet title={lacks.length ? lacksTitle : m.your_routes} bind:open={choosing}>
		{#if routeError}<p role="alert">{phrase(routeError)}</p>{/if}
		{#if estimating}<p role="status">{m.estimating}</p>{/if}
		{#if lacks.length}
			<form class="know" onsubmit={know}>
				{#if lacks.includes('weight')}
					<label>
						{m.weight_kg}
						<input name="weight" type="number" step="0.1" min="30" max="250" required />
					</label>
				{/if}
				{#if lacks.includes('ftp')}
					<label>
						{m.ftp_w}
						<input name="ftp" type="number" step="1" min="30" max="2500" required />
					</label>
				{/if}
				<button class="go" disabled={!!estimating}>{m.next}</button>
			</form>
		{:else}
			{@render routes({
				chosen: ownRoad ? (road?.routeId ?? null) : null,
				busy: !!estimating,
				pick: (id) => void pickRoute(id)
			})}
		{/if}
	</Sheet>

	{#if goal}
		<PlanOptions
			bind:this={options}
			bind:name
			bind:start={() => start, (value) => (startChosen = value)}
			bind:date
			bind:fast
			bind:priority
			bind:periodization={() => periodization, (value) => (shapeChosen = value)}
			usualName={(ownRoad && road?.name) || goal.name}
			aims={!!goal.faster}
			fitness={!template}
			dated={() => {
				if (step === 'date' && date) void show('days');
			}}
		/>
	{/if}
</div>

<style>
	.setup {
		container: setup / inline-size;
		scroll-margin-top: 0.75rem;
	}
	h3 {
		margin: 0 0 0.9rem;
		font-size: 1.5rem;
		letter-spacing: -0.03em;
		line-height: 1.15;
		text-wrap: balance;
	}
	/* Questions take the focus when their step opens, for screen readers; they are no controls. */
	h3:focus-visible {
		outline: none;
	}
	fieldset {
		display: grid;
		gap: 1rem;
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	/* The chosen poster as a landscape, with the answers on a sheet over its foot. */
	[data-step='date'] .card,
	[data-step='days'] .card {
		overflow: hidden;
		border: 1px solid var(--color-border);
		border-radius: 1.75rem;
		background: var(--color-surface);
	}
	/* As tall as leaves room for a month below it. */
	.scene {
		position: relative;
		height: clamp(17rem, calc(100dvh - 30.5rem - var(--switch-height)), 24rem);
		background: var(--sky);
		color: var(--on-sky);
	}
	.head {
		position: relative;
		padding: 0.75rem 1rem 0;
	}
	.bar {
		display: flex;
		gap: 0.5rem;
	}
	.bar button {
		height: 2.75rem;
		border: 0;
		border-radius: 99px;
		background: var(--poster-paper);
		color: var(--poster-ink);
	}
	.icon {
		display: grid;
		place-items: center;
		width: 2.75rem;
		padding: 0;
	}
	.icon svg {
		width: 1.4rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.said {
		padding: 0 1.1rem;
		font-weight: 600;
	}
	.more {
		margin-left: auto;
	}
	.name {
		max-width: none;
		margin: 0;
		padding-top: 0.6rem;
		overflow: hidden;
		font-size: clamp(1.125rem, calc((100cqi - 2.5rem) / (var(--letters) * 0.56)), 2.75rem);
		font-weight: 750;
		letter-spacing: -0.03em;
		line-height: 1.1;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.know {
		display: grid;
		gap: 0.85rem;
	}
	.know label {
		display: grid;
		gap: 0.25rem;
		font-weight: 600;
	}
	.road {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1rem;
		max-width: none;
		margin: 0.35rem 0 0;
		font-size: 1.0625rem;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
	}
	[data-step='date'] .sheet,
	[data-step='days'] .sheet {
		position: relative;
		margin-top: -26px;
		padding: 1.4rem 1rem 1rem;
		border-radius: 1.6rem 1.6rem 0 0;
		background: var(--color-surface);
	}

	/* Every goal at once; each poster is its goal's button. */
	.wall {
		display: grid;
		grid-template-columns: 1fr 1fr;
		grid-auto-rows: 8.75rem;
		gap: 0.625rem;
	}
	.wall :global(.poster[aria-pressed='true']) {
		box-shadow:
			0 0 0 3px var(--color-surface),
			0 0 0 6px var(--color-text);
	}

	.end {
		display: grid;
		gap: 0.85rem;
		padding-top: 1rem;
	}
	.end .growth {
		padding: 0.65rem 0.75rem;
		border-radius: 8px;
		background: var(--color-warn-soft);
		color: var(--color-text-strong);
	}
	.end p {
		margin: 0;
		font-size: 1.0625rem;
		font-variant-numeric: tabular-nums;
		overflow-wrap: anywhere;
	}

	/* One question at a time where there is room for one. */
	[data-step='goal'] [data-section]:not([data-section='goal']) {
		display: none;
	}
	@container setup (max-width: 57.99rem) {
		[data-step='date'] [data-section]:not([data-section='date']),
		[data-step='days'] [data-section]:not([data-section='days']) {
			display: none;
		}
	}
	@container setup (min-width: 30rem) {
		.wall {
			grid-template-columns: repeat(4, 1fr);
			grid-auto-rows: 15rem;
		}
		[data-section='date'],
		[data-section='days'] {
			width: min(100%, 34rem);
			margin-inline: auto;
		}
	}
	/* Room for all three: goal, date and days side by side under the season. */
	@container setup (min-width: 58rem) {
		h3 {
			font-size: 1.35rem;
		}
		.scene {
			height: 21rem;
		}
		.head {
			padding: 1.1rem 2rem 0;
		}
		.bar {
			position: absolute;
			top: 1.1rem;
			right: 2rem;
		}
		.back,
		.said {
			display: none;
		}
		.name {
			padding: 0 4rem 0 0;
			font-size: clamp(1.5rem, calc((100cqi - 9rem) / (var(--letters) * 0.56)), 4.25rem);
		}
		[data-step='date'] .sheet,
		[data-step='days'] .sheet {
			display: grid;
			grid-template-columns: 1.1fr 1fr 1fr;
			gap: 2.25rem;
			padding: 1.75rem 2rem 2rem;
		}
		[data-section='date'],
		[data-section='days'] {
			width: auto;
			margin: 0;
			min-width: 0;
		}
		[data-step='goal'] h3 {
			font-size: 2.25rem;
		}
		[data-step='goal'] .wall {
			display: grid;
			grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
			grid-auto-rows: 20rem;
		}
		[data-step='goal'] .wall :global(.poster) {
			min-width: 0;
			height: 20rem;
			padding: 1.1rem 0.8rem;
			border-radius: 1.6rem;
		}
		[data-step='goal'] .wall :global(.poster b) {
			font-size: clamp(1.05rem, 1.75cqi, 1.9rem);
		}
		[data-step='date'] .wall,
		[data-step='days'] .wall {
			grid-template-columns: repeat(auto-fill, minmax(5.6rem, 1fr));
			grid-auto-rows: 7.75rem;
		}
		[data-step='date'] .wall :global(.poster),
		[data-step='days'] .wall :global(.poster) {
			padding: 0.6rem;
			border-radius: 1rem;
		}
		[data-step='date'] .wall :global(.poster b),
		[data-step='days'] .wall :global(.poster b) {
			font-size: 0.875rem;
		}
		[data-step='date'] .wall :global(.poster small),
		[data-step='days'] .wall :global(.poster small) {
			display: none;
		}
	}

	:global(::view-transition-group(setup-poster)) {
		animation-duration: 0.42s;
		animation-timing-function: cubic-bezier(0.2, 0.8, 0.2, 1);
	}
</style>
