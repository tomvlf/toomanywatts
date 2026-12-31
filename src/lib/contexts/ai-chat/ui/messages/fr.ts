// SPDX-License-Identifier: Apache-2.0
/**
 * @file The ai-chat context's words in French. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong arguments.
 */

import { pluralForms } from '$lib/shared-kernel/locale';
import type { Messages } from './en';

const p = pluralForms('fr');

/** "de" before a word, with the elision French makes before a vowel: "de samedi", "d’aujourd’hui". */
const de = (word: string) => (/^[aeiouyéèêëàâäîïôöùûü]/i.test(word) ? `d’${word}` : `de ${word}`);

/** A word with a small first letter, to use it inside a sentence. */
const small = (word: string) => word.charAt(0).toLowerCase() + word.slice(1);

export const fr: Messages = {
	loading: 'Chargement…',
	offline: 'Hors ligne',
	provider: 'Fournisseur',
	model: 'Modèle',
	key_label: 'Clé',
	connected: 'Connecté',
	save_model: 'Enregistrer le modèle',
	disconnect: 'Se déconnecter',
	api_key_label: 'Clé API',
	checking: 'Vérification…',
	connect: 'Connecter',
	connected_mistral: (model) => `Connecté à Mistral avec le modèle ${model}.`,
	model_now: (model) => `Le modèle est maintenant ${model}.`,
	disconnected_ai:
		'Déconnecté. La clé a été supprimée de ce navigateur. Vos chats restent sur cet appareil.',

	ai_request_disclosure:
		'Votre clé reste dans ce navigateur, n’est envoyée qu’à api.mistral.ai et n’est jamais ' +
		'sauvegardée. Une requête contient votre question, ce chat et un élément joint ; le ' +
		'conseiller peut aussi lire votre plan, vos séances, vos totaux d’entraînement et des ' +
		'activités une par une, et ce qu’il lit est envoyé aussi, jamais de carte. Il ne peut ' +
		'proposer de changement à votre plan que par des outils audités : rien n’est enregistré ' +
		'tant que vous n’appuyez pas sur le bouton. Vos chats restent sur cet appareil et font ' +
		'partie d’une sauvegarde. Rien d’autre ne quitte cet appareil, et aucune requête IA ne ' +
		'tourne pendant une sortie. Ce n’est pas un avis médical.',

	chat_unavailable: (cause) => `Chat indisponible : ${cause}`,
	no_answer: 'Mistral n’a envoyé aucune réponse.',
	plan_changed: 'Votre plan a changé. Voici ce qu’il serait maintenant.',

	chat_title: 'Chat',
	earlier_chats: 'Chats précédents',
	new_chat: 'Nouveau chat',
	this_chat: 'Ce chat',
	whats_on_your_mind: 'Qu’avez-vous en tête ?',
	make_this_plan: 'Créer ce plan',
	change_my_plan: 'Modifier mon plan',
	no: 'Non',
	changed: 'Modifié',
	put_back: 'Remis en place',
	nothing_changed: 'Rien n’a changé',
	undo: 'Annuler',
	changed_period: 'Modifié.',
	put_back_period: 'Remis en place.',
	not_changed_period: 'Non modifié.',
	stopped: 'Arrêté',
	thinking: 'Réflexion',
	reading_name: (name) => `Lecture de ${name}`,
	what_was_sent: 'Ce qui a été envoyé',
	used_line: (name, more) => `Utilisé : ${name}${more > 0 ? ` et ${more} autres` : ''}`,
	try_again: 'Réessayer',
	connect_mistral_to_ask: 'Connectez Mistral pour poser une question',
	no_connection: 'Pas de connexion',
	ai_off_riding: 'L’IA est désactivée pendant la sortie',
	remove_thing: (name) => `Retirer ${name}`,
	add_ride_or_workout: 'Ajouter une sortie ou une séance',
	message: 'Message',
	stop: 'Arrêter',
	send: 'Envoyer',
	mistral_gets: 'Mistral reçoit ce chat et les données nécessaires',
	your_week: 'Votre semaine',
	talk_about: 'Parler de',
	earlier: 'Précédents',
	no_chats_yet: 'Pas encore de chats',
	delete_chat: (name) => `Supprimer ${name}`,
	your_question: 'Votre question',
	what_came_before: 'Ce qui précédait',
	to_mistral_with_key: 'Vers api.mistral.ai, avec votre propre clé.',
	what_goes_to_mistral: 'Ce qui part vers Mistral',
	connect_mistral: 'Connecter Mistral',

	couldnt_open_data: (cause) => `Impossible d’ouvrir vos données. ${cause}`,
	fits_rules: 'Respecte les règles du coach',
	takes_place: 'Remplace votre plan',
	open_coach: 'Ouvrir Coach',
	if_say_yes: 'Si vous dites oui',
	say_yes_named: (name) => `${name}, si vous dites oui`,
	this_week: 'Cette semaine',
	next_week: 'Semaine prochaine',
	week_of: (date) => `Semaine du ${date}`,
	plan_line: (weeks, hoursText) =>
		`${p(weeks, { one: '1 semaine', other: `${weeks} semaines` })}, au plus ${hoursText} par semaine`,
	plan_summary: (name, date, line) => `Un plan pour ${name}, ${date} : ${line}`,
	plan_picture_line: (date, line) => `${date}. ${line}`,

	day_today: 'aujourd’hui',
	day_tomorrow: 'demain',
	activity_name_date: (sport, when) => `${sport} du ${when}`,
	activity_name_day: (when, sport) => `${sport} ${de(small(when))}`,
	ride_words: (name) => name,
	workout_of: (day) => `La séance ${de(day)}`,
	plan_with_date: (date) => `Votre plan, ${date}`,
	cant_train: (day) => `Je ne peux pas m’entraîner ${day}`,
	legs_tired: 'Mes jambes sont fatiguées',
	how_was: (name) => `C’était comment, ${small(name)} ?`,
	ready_for: (goal) => `Serai-je prêt pour ${goal} ?`,
	getting_fitter: 'Est-ce que je progresse ?',
	eat_long_ride: 'Que manger pendant une longue sortie ?',
	how_often_rest: 'À quelle fréquence me reposer ?',
	ask_how_did_it_go: 'Comment c’était ?',
	ask_too_hard: 'C’était trop dur ?',
	ask_differently: 'Que faire différemment la prochaine fois ?',
	ask_why_this_workout: 'Pourquoi cette séance ?',
	ask_only_45: 'Et si je n’ai que 45 minutes ?',
	ask_what_it_trains: 'Qu’est-ce que ça travaille ?',
	ask_will_i_be_ready: 'Serai-je prêt ?',
	ask_which_matter: 'Quelles séances comptent le plus ?',
	ask_too_much: 'Mon plan est-il trop chargé ?'
};
