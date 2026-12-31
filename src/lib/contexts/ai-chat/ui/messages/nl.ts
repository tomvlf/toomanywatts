// SPDX-License-Identifier: Apache-2.0
/**
 * @file The ai-chat context's words in Dutch. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import type { Messages } from './en';

const p = pluralForms('nl');

/** A word with a small first letter, to use it inside a sentence. */
const small = (word: string) => word.charAt(0).toLowerCase() + word.slice(1);

export const nl: Messages = {
	loading: 'Laden…',
	offline: 'Offline',
	provider: 'Provider',
	model: 'Model',
	key_label: 'Sleutel',
	connected: 'Verbonden',
	save_model: 'Model opslaan',
	disconnect: 'Verbinding verbreken',
	api_key_label: 'API-sleutel',
	checking: 'Controleren…',
	connect: 'Verbinden',
	connected_mistral: (model) => `Verbonden met Mistral met model ${model}.`,
	model_now: (model) => `Model is nu ${model}.`,
	disconnected_ai:
		'Verbinding verbroken. De sleutel is uit deze browser verwijderd. Je chats blijven op dit apparaat.',

	ai_request_disclosure:
		'Uw sleutel blijft in deze browser, wordt alleen naar api.mistral.ai gestuurd en wordt ' +
		'nooit in een back-up opgenomen. Een verzoek bevat uw vraag, deze chat en één ' +
		'bijgevoegd item; de adviseur kan ook uw plan, trainingen, trainingstotalen en ' +
		'afzonderlijke activiteiten lezen, en wat hij leest wordt ook meegestuurd, nooit een ' +
		'kaart. Hij kan alleen een wijziging van uw plan voorstellen via gecontroleerde tools: ' +
		'er wordt niets opgeslagen totdat u op de knop drukt. Uw chats blijven op dit apparaat ' +
		'en maken deel uit van een back-up. Er vertrekt niets anders van dit apparaat, en er ' +
		'loopt geen AI-verzoek tijdens een rit. Geen medisch advies.',

	chat_unavailable: (cause) => `Chat niet beschikbaar: ${cause}`,
	no_answer: 'Mistral stuurde geen antwoord.',
	plan_changed: 'Je plan is veranderd. Dit is hoe het er nu uit zou zien.',

	chat_title: 'Chat',
	earlier_chats: 'Eerdere chats',
	new_chat: 'Nieuwe chat',
	this_chat: 'Deze chat',
	whats_on_your_mind: 'Waar denk je aan?',
	make_this_plan: 'Dit plan maken',
	change_my_plan: 'Mijn plan wijzigen',
	no: 'Nee',
	changed: 'Gewijzigd',
	put_back: 'Teruggezet',
	nothing_changed: 'Niets gewijzigd',
	undo: 'Ongedaan maken',
	changed_period: 'Gewijzigd.',
	put_back_period: 'Teruggezet.',
	not_changed_period: 'Niet gewijzigd.',
	stopped: 'Gestopt',
	thinking: 'Denken',
	reading_name: (name) => `Lezen van ${name}`,
	what_was_sent: 'Wat is verzonden',
	used_line: (name, more) => `Gebruikt: ${name}${more > 0 ? ` en ${more} andere` : ''}`,
	try_again: 'Opnieuw proberen',
	connect_mistral_to_ask: 'Verbind Mistral om een vraag te stellen',
	no_connection: 'Geen verbinding',
	ai_off_riding: 'AI is uit tijdens het rijden',
	remove_thing: (name) => `${name} verwijderen`,
	add_ride_or_workout: 'Een rit of training toevoegen',
	message: 'Bericht',
	stop: 'Stoppen',
	send: 'Verzenden',
	mistral_gets: 'Mistral krijgt deze chat en de benodigde gegevens',
	your_week: 'Jouw week',
	talk_about: 'Praten over',
	earlier: 'Eerder',
	no_chats_yet: 'Nog geen chats',
	delete_chat: (name) => `${name} verwijderen`,
	your_question: 'Je vraag',
	what_came_before: 'Wat eraan voorafging',
	to_mistral_with_key: 'Naar api.mistral.ai, met je eigen sleutel.',
	what_goes_to_mistral: 'Wat naar Mistral gaat',
	connect_mistral: 'Mistral verbinden',

	couldnt_open_data: (cause) => `Kan je gegevens niet openen. ${cause}`,
	fits_rules: 'Voldoet aan de regels van de coach',
	takes_place: 'Vervangt je plan',
	open_coach: 'Coach openen',
	if_say_yes: 'Als je ja zegt',
	say_yes_named: (name) => `${name}, als je ja zegt`,
	this_week: 'Deze week',
	next_week: 'Volgende week',
	week_of: (date) => `Week van ${date}`,
	plan_line: (weeks, hoursText) =>
		`${p(weeks, { one: '1 week', other: `${weeks} weken` })}, maximaal ${hoursText} per week`,
	plan_summary: (name, date, line) => `Een plan voor ${name}, ${date}: ${line}`,
	plan_picture_line: (date, line) => `${date}. ${line}`,

	day_today: 'vandaag',
	day_tomorrow: 'morgen',
	activity_name_date: (sport, when) => `${sport} van ${when}`,
	activity_name_day: (when, sport) => `${sport} van ${small(when)}`,
	ride_words: (name) => name,
	workout_of: (day) => `De training van ${day}`,
	plan_with_date: (date) => `Je plan, ${date}`,
	cant_train: (day) => `Ik kan ${day} niet trainen`,
	legs_tired: 'Mijn benen zijn moe',
	how_was: (name) => `Hoe was ${small(name)}?`,
	ready_for: (goal) => `Ben ik klaar voor ${goal}?`,
	getting_fitter: 'Word ik fitter?',
	eat_long_ride: 'Wat eet ik tijdens een lange rit?',
	how_often_rest: 'Hoe vaak moet ik rusten?',
	ask_how_did_it_go: 'Hoe ging het?',
	ask_too_hard: 'Was het te zwaar?',
	ask_differently: 'Wat doe ik de volgende keer anders?',
	ask_why_this_workout: 'Waarom deze training?',
	ask_only_45: 'Wat als ik maar 45 minuten heb?',
	ask_what_it_trains: 'Wat traint dit?',
	ask_will_i_be_ready: 'Ben ik er klaar voor?',
	ask_which_matter: 'Welke trainingen zijn het belangrijkst?',
	ask_too_much: 'Is mijn plan te veel?'
};
