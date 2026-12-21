<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import { SPORTS } from '$lib/shared-kernel/sports';
	import type { AdvisorPart, AskOptions, AttachmentRef } from '../application/dto';

	// Unlike the cockpit, chat starts with no sport context. Selection must be deliberate.
	// `all` selects every registered sport, so a sport added later is included too.
	let sport = $state('');
	const selected = () => (sport === 'all' ? Object.keys(SPORTS) : sport ? [sport] : []);
	let {
		ask
	}: {
		ask: (question: string, options?: AskOptions) => AsyncIterable<Result<AdvisorPart>>;
	} = $props();
	let question = $state(''),
		response = $state(''),
		error = $state(''),
		busy = $state(false);
	let attachmentKind = $state<'none' | 'workout' | 'plan' | 'activity'>('none');
	let attachmentId = $state('');
	/** Tool activity lines, newest last; the answer text stays separate from them. */
	let activity = $state<{ name: string; ok: boolean }[]>([]);
	/** Data-first labels for the tool activity lines; unknown tools fall back to their name. */
	const toolLabel = (name: string, ok: boolean): string => {
		const labels: Record<string, [string, string]> = {
			get_plan_calendar: ['Read the plan calendar.', 'Could not read the plan calendar.'],
			list_workouts: ['Read the workout catalog.', 'Could not read the workout catalog.'],
			get_activity_summary: ['Read the activity.', 'Could not read the activity.'],
			get_planning_history: ['Read training history.', 'Could not read training history.'],
			create_plan: ['Created a plan.', 'Could not create the plan.'],
			revise_plan: ['Revised the plan.', 'Could not revise the plan.']
		};
		const pair = labels[name];
		return pair ? pair[ok ? 0 : 1] : ok ? `Ran ${name}.` : `${name} failed.`;
	};
	const attachment = (): AttachmentRef | undefined =>
		attachmentKind === 'none' || !attachmentId.trim()
			? undefined
			: { kind: attachmentKind, id: attachmentId.trim() };

	/** Stream the answer as plain text, never as HTML or actions; tool runs show as lines. */
	async function askQuestion(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		response = '';
		error = '';
		activity = [];
		try {
			for await (const part of ask(question, {
				sports: selected(),
				attachment: attachment()
			})) {
				if (!part.ok) error = part.error;
				else if (part.value.kind === 'text') response += part.value.text;
				else activity.push({ name: part.value.name, ok: part.value.ok });
			}
		} catch (cause) {
			error = `Chat unavailable: ${String(cause)}`;
		} finally {
			busy = false;
		}
	}
</script>

<h2>Ask</h2>
<p id="chat-disclosure">
	Sends your question, the sports you pick and one attached item to <strong>api.mistral.ai</strong>.
	The advisor may read your plan, catalog and activity summaries, and change plans only through
	audited tools when you ask. Nothing else leaves this device, and no request runs during a ride.
</p>
<form class="training-fields" onsubmit={askQuestion}>
	<label>
		Sport
		<select bind:value={sport}>
			<option value="">No sport selected</option>
			<option value="all">All sports</option>
			{#each Object.values(SPORTS) as item (item.id)}
				<option value={item.id}>{item.label}</option>
			{/each}
		</select>
	</label>
	<label>
		Attach
		<select bind:value={attachmentKind}>
			<option value="none">Nothing</option>
			<option value="workout">Workout</option>
			<option value="plan">Plan</option>
			<option value="activity">Activity</option>
		</select>
	</label>
	{#if attachmentKind !== 'none'}
		<label>
			{attachmentKind} ID
			<input bind:value={attachmentId} required />
		</label>
	{/if}
	<label>Question <input required maxlength="2000" bind:value={question} /></label>
	<button disabled={busy}>Ask</button>
</form>
{#each activity as item, index (index)}
	<p class="tool">{toolLabel(item.name, item.ok)}</p>
{/each}
<p role="status">{response}</p>
<p role="alert" class="error">{error}</p>

<style>
	form button {
		flex: 0 0 auto;
		min-height: 44px;
	}
	.tool {
		margin: 0.25rem 0;
		font-size: 0.875rem;
	}
</style>
