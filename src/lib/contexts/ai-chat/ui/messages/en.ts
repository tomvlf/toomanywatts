// SPDX-License-Identifier: Apache-2.0
/**
 * @file The ai-chat context's words in English. This file is the contract: `Messages` is its
 * type, and fr.ts and nl.ts must match it exactly — the TypeScript compiler fails the build
 * when a key is missing, extra or has the wrong arguments. Read messages through `messages()`
 * in index.ts, never by importing this file directly.
 */

import { pluralForms } from '$lib/shared-kernel/locale';

const p = pluralForms('en');

/** A word with a small first letter, to use it inside a sentence. */
const small = (word: string) => word.charAt(0).toLowerCase() + word.slice(1);

export const en = {
	/** The AI settings panel. */
	loading: 'Loading…',
	offline: 'Offline',
	provider: 'Provider',
	model: 'Model',
	key_label: 'Key',
	connected: 'Connected',
	save_model: 'Save model',
	disconnect: 'Disconnect',
	api_key_label: 'API key',
	checking: 'Checking…',
	connect: 'Connect',
	connected_mistral: (model: string) => `Connected to Mistral with model ${model}.`,
	model_now: (model: string) => `Model is now ${model}.`,
	disconnected_ai:
		'Disconnected. The key is gone from this browser. Your chats stay on this device.',

	/**
	 * The one disclosure every AI surface shows: what a request contains and where it goes.
	 * Its meaning is fixed by the platform rules — translate it whole, never in parts.
	 */
	ai_request_disclosure:
		'Your key stays in this browser, is sent only to api.mistral.ai and is never backed up. ' +
		'A request holds your question, this chat and one attached item; the advisor may also read your ' +
		'plan, workouts, training totals and single activities, and what it reads is sent too, never a map. ' +
		'It can only suggest a change to your plan through audited tools: nothing is saved until you press the button. ' +
		'Your chats stay on this device and are part of a backup. ' +
		'Nothing else leaves this device, and no AI request runs during a ride. Not medical advice.',

	/** The chat session (chat-session.svelte.ts). The cause itself stays as it is. */
	chat_unavailable: (cause: string) => `Chat unavailable: ${cause}`,
	no_answer: 'Mistral sent no answer.',
	plan_changed: 'Your plan changed. This is what it would be now.',

	/** The chat page (ChatPage.svelte). */
	chat_title: 'Chat',
	earlier_chats: 'Earlier chats',
	new_chat: 'New chat',
	this_chat: 'This chat',
	whats_on_your_mind: 'What’s on your mind?',
	make_this_plan: 'Make this plan',
	change_my_plan: 'Change my plan',
	no: 'No',
	changed: 'Changed',
	put_back: 'Put back',
	nothing_changed: 'Nothing changed',
	undo: 'Undo',
	changed_period: 'Changed.',
	put_back_period: 'Put back.',
	not_changed_period: 'Not changed.',
	stopped: 'Stopped',
	thinking: 'Thinking',
	/** What the app is reading for the answer; the name comes from what was read. */
	reading_name: (name: string) => `Reading ${name}`,
	what_was_sent: 'What was sent',
	used_line: (name: string, more: number) =>
		`Used ${name}${more > 0 ? ` and ${more} more` : ''}`,
	try_again: 'Try again',
	connect_mistral_to_ask: 'Connect Mistral to ask',
	no_connection: 'No connection',
	ai_off_riding: 'AI is off while you ride',
	remove_thing: (name: string) => `Remove ${name}`,
	add_ride_or_workout: 'Add a ride or workout',
	message: 'Message',
	stop: 'Stop',
	send: 'Send',
	mistral_gets: 'Mistral gets this chat and the data it needs',
	your_week: 'Your week',
	talk_about: 'Talk about',
	earlier: 'Earlier',
	no_chats_yet: 'No chats yet',
	delete_chat: (name: string) => `Delete ${name}`,
	your_question: 'Your question',
	what_came_before: 'What came before it',
	to_mistral_with_key: 'To api.mistral.ai, with your own key.',
	what_goes_to_mistral: 'What goes to Mistral',
	connect_mistral: 'Connect Mistral',

	/** The chat route (src/routes/chat). */
	couldnt_open_data: (cause: string) => `Couldn't open your data. ${cause}`,
	fits_rules: 'Fits the coach’s rules',
	takes_place: 'Takes the place of your plan',
	open_coach: 'Open Coach',
	if_say_yes: 'If you say yes',
	say_yes_named: (name: string) => `${name}, if you say yes`,
	this_week: 'This week',
	next_week: 'Next week',
	week_of: (date: string) => `Week of ${date}`,
	plan_line: (weeks: number, hoursText: string) =>
		`${p(weeks, { one: '1 week', other: `${weeks} weeks` })}, at most ${hoursText} a week`,
	plan_summary: (name: string, date: string, line: string) =>
		`A plan for ${name}, ${date}: ${line}`,
	plan_picture_line: (date: string, line: string) => `${date}. ${line}`,

	/** The opening questions and the things they are about (src/routes/chat/starters.ts). */
	day_today: 'today',
	day_tomorrow: 'tomorrow',
	/** "Ride of 12 Dec": the sport's own label and the day word come from their contexts. */
	activity_name_date: (sport: string, when: string) => `${sport} of ${when}`,
	/** "Saturday's ride". */
	activity_name_day: (when: string, sport: string) => `${when}’s ${sport.toLowerCase()}`,
	/** How an activity's name reads inside a question. */
	ride_words: (name: string) =>
		/^(Today|Yesterday)/.test(name)
			? small(name)
			: / of /.test(name)
				? `my ${small(name)}`
				: name,
	workout_of: (day: string) => `The workout of ${day}`,
	plan_with_date: (date: string) => `Your plan, ${date}`,
	cant_train: (day: string) => `I can’t train ${day}`,
	legs_tired: 'My legs are tired',
	how_was: (name: string) => `How was ${name}?`,
	ready_for: (goal: string) => `Will I be ready for ${goal}?`,
	getting_fitter: 'Am I getting fitter?',
	eat_long_ride: 'What do I eat on a long ride?',
	how_often_rest: 'How often should I rest?',
	ask_how_did_it_go: 'How did it go?',
	ask_too_hard: 'Was it too hard?',
	ask_differently: 'What do I do differently next time?',
	ask_why_this_workout: 'Why this workout?',
	ask_only_45: 'What if I only have 45 minutes?',
	ask_what_it_trains: 'What does it train?',
	ask_will_i_be_ready: 'Will I be ready?',
	ask_which_matter: 'Which workouts matter most?',
	ask_too_much: 'Is my plan too much?'
};

/** The shape every locale's catalog must have. */
export type Messages = typeof en;
