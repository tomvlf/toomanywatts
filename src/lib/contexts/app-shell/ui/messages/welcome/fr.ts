// SPDX-License-Identifier: Apache-2.0
/**
 * @file The welcome page's words in French. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong type.
 * Keys ending in _html carry reviewed inline markup and are injected raw.
 */

import type { Messages } from './en';

export const fr: Messages = {
	meta_title: 'Too Many Watts : sachez quoi rouler aujourd’hui',
	meta_description:
		'Une application d’entraînement gratuite pour le vélo, la course à pied, la natation et l’aviron. Elle planifie votre saison, pilote votre home trainer et montre votre forme. Sans compte, et vos données restent sur votre appareil.',
	meta_og_title: 'Sachez quoi rouler aujourd’hui',
	meta_og_description:
		'Too Many Watts planifie votre saison, pilote votre home trainer et montre votre forme. Gratuit, sans compte.',

	chrome_skip: 'Aller au contenu',
	chrome_nav_aria: 'Sur cette page',
	chrome_nav_what: 'Ce qu’elle fait',
	chrome_nav_compare: 'Comparer',
	chrome_nav_start: 'Commencer',
	chrome_open_app: 'Ouvrir l’app',
	chrome_lang_aria: 'Langue',

	hero_h1: 'Sachez quoi rouler aujourd’hui',
	hero_p:
		'Too Many Watts planifie votre saison, guide vos entraînements et montre votre forme. Gratuit, sans compte, et vos données restent sur votre appareil.',
	hero_alt_ride:
		'Une sortie dans l’app : 177 watts sur 177, intervalle 2 sur 6, 35 secondes restantes.',
	hero_alt_home:
		'La page d’accueil de l’app : aujourd’hui une sortie difficile de 1 h 15 dessinée en coureur parmi les collines, la semaine, la forme et l’objectif.',

	what_h2: 'Une route vers votre objectif',
	what_p:
		'Choisissez une gran fondo, 100 km, une course par étapes, un semi-marathon, un marathon, 1 500 m de nage, 3/5 km en eau libre ou une course d’aviron du 2 000 m au semi-marathon, et les jours où vous pouvez vous entraîner. Vous obtenez chaque semaine jusqu’à ce jour, et la route change quand votre entraînement change.',
	what_note: 'Pas encore d’objectif ? Choisissez « Get fitter » (devenez plus fort).',
	what_alt:
		'La page du coach : une saison dessinée en route qui monte vers une gran fondo dans 73 jours, avec la sortie difficile du jour.',

	cal_h2: 'Voyez le mois entier',
	cal_p:
		'Chaque jour est une barre : plus elle est haute, plus la sortie est longue ; la couleur est l’effort, pleine c’est fait, pâle c’est à venir. Un appui sur un jour ouvre ses sorties.',
	cal_alt:
		'La page calendrier : février en grille de jours, chacun une barre dont la hauteur est la longueur de la sortie et la couleur son effort, et la sortie du jour choisi avec la forme de son entraînement.',

	ride_h2: 'Elle pilote votre home trainer',
	ride_p:
		'Choisissez parmi plus de 3 400 entraînements et votre home trainer suit chaque intervalle. Ou roulez un parcours GPX ou l’une de vos ascensions, et sentez la pente.',
	ride_note: 'Les ceintures cardiaques, capteurs de puissance et de cadence fonctionnent aussi.',
	ride_alt:
		'L’écran de sortie : l’entraînement enroulé autour d’un cadran, la cible et votre puissance au centre, et le temps restant en grands chiffres.',

	lib_h2: 'Trouvez votre prochain entraînement',
	lib_p:
		'Filtrez la bibliothèque par durée et par effort. Chaque entraînement est dessiné en sa forme : l’échauffement, les intervalles et le retour au calme, chaque étape dans la couleur de sa zone. Les entraînements de natation utilisent mètres et repos, avec une page piscine en grands caractères qui fonctionne hors ligne. Les entraînements d’aviron sont en minutes et en watts.',
	lib_alt:
		'La page bibliothèque : des entraînements tempo d’une heure comme 20 × 1 min et 3 × 12 min, chacun dessiné en intervalles, avec un bouton Start à côté.',

	fit_h2: 'Sachez où vous en êtes',
	fit_p:
		'Votre forme, votre fraîcheur et votre puissance, en une image et en mots simples. Chaque activité compte, aussi celles d’avant votre arrivée ici.',
	fit_alt:
		'La page athlète : on s’entraîne bien, fatigué et en progrès, avec une FTP de 255 watts.',

	time_h2: 'La Machine temporelle',
	time_p:
		'Êtes-vous meilleur qu’avant ? Placez aujourd’hui à côté de n’importe quel jour de votre passé : il y a un an, le mois dernier ou votre meilleur jour. Elle vous montre la différence de quatre façons.',
	time_alt_numbers:
		'Plus fort maintenant : sept chiffres sur sept sont meilleurs qu’il y a un an, comme une FTP de 255 contre 232.',
	time_h3_numbers: 'Chiffres',
	time_p_numbers: 'Forme, heures, FTP et meilleurs efforts, côte à côte.',
	time_alt_climbs:
		'Mont Ventoux, 12:49 plus vite : deux coureurs sur la route du sommet, celui d’aujourd’hui devant.',
	time_h3_climbs: 'Ascensions',
	time_p_climbs: 'Vous vous racez vous-même jusqu’au Mont Ventoux. Pour les coureurs : une course.',
	time_alt_power: 'Puissance sur 20 minutes : 262 watts aujourd’hui, 241 il y a un an.',
	time_h3_power: 'Puissance',
	time_p_power: 'Glissez à tout moment et voyez les watts gagnés. Pour les coureurs : l’allure.',
	time_alt_bottles:
		'Plus en forme : la bouteille du jour est bien plus haute que celle d’il y a un an.',
	time_h3_bottles: 'Bouteilles',
	time_p_bottles: 'Une bouteille plus haute est plus en forme, une plus remplie est plus fraîche.',
	time_credit:
		'Les temps d’ascension sont des estimations à partir de vos propres chiffres. La puissance sur une durée sans meilleur effort aussi.',

	climbs_h2: 'Elle trouve vos ascensions',
	climbs_p:
		'Vous n’avez rien à marquer. L’app cherche dans chaque sortie avec GPS et altitude les ascensions, aussi dans les sorties importées, et vous chronomètre sur chacune.',
	climbs_dt_found: 'Trouvées',
	climbs_dd_found:
		'Toute colline de 30 m de dénivelé ou plus, d’au moins 300 m de long et 3 % de pente.',
	climbs_dt_named: 'Nommées',
	climbs_dd_named:
		'Elle connaît 2 407 ascensions nommées dans neuf pays, de l’Oude Kwaremont au Mont Ventoux. Une colline inconnue reçoit son nom de vous.',
	climbs_dt_compared: 'Comparées',
	climbs_dd_compared: 'Refaites-la et vous voyez tous vos temps, avec votre meilleur marqué.',
	climbs_credit_html:
		'Données d’ascensions © <a href="https://www.openstreetmap.org/copyright">contributeurs OpenStreetMap</a> (ODbL) ; <a href="https://github.com/cycletrip/european-climbs-dataset">CycleTrip</a>, CC BY 4.0. Altitudes : Copernicus EU-DEM.',
	climbs_alt_list:
		'La page ascensions : 15 ascensions sur 145 des Ardennes flamandes parcourues, sur une carte et dans une liste avec les meilleurs temps.',
	climbs_alt_detail:
		'Oude Kwaremont, 1,6 km à 4,1 % : un meilleur temps de 4:55, et chaque temps précédent avec sa date.',

	act_h2: 'Chaque activité, en détail',
	act_p:
		'Le parcours sur la carte ou les longueurs de piscine et les chiffres clés en un coup d’œil, avec chaque ascension, kilomètre et meilleur effort en dessous. Touchez une partie pour la voir sur la carte et dans les graphiques.',
	act_alt:
		'La page activité : une sortie dans les Ardennes flamandes dessinée sur la carte, avec distance, temps, vitesse, dénivelé et puissance en un coup d’œil et le graphique d’altitude en dessous.',

	heat_h2: 'Voyez votre carte grandir',
	heat_p:
		'Chaque sortie à vélo ou à pied illumine ses routes sur la heatmap, plus fort quand vous y passez souvent. Lancez la lecture et les mois défilent, avec les nouvelles routes de chaque mois dans leur couleur.',
	heat_note: 'Touchez une route pour voir chaque passage.',
	heat_alt:
		'La heatmap en décembre 2026 : 286 km de routes, dont 26 km nouveaux, avec une barre par mois.',

	why_h2: 'Pourquoi rouler avec',
	why_dt_free: 'Gratuite',
	why_dd_free_html:
		'Sans abonnement, sans publicité. Le code est <a href="https://github.com/tomvlf/toomanywatts">open source</a>.',
	why_dt_yours: 'À vous',
	why_dd_yours: 'Vos activités sont stockées sur votre appareil. Nous ne pouvons pas les voir.',
	why_dt_offline: 'Hors ligne',
	why_dd_offline: 'Après la première visite, elle fonctionne sans internet, même dans la cave.',
	why_dt_explained: 'Expliquée',
	why_dd_explained_html:
		'<a href="https://github.com/tomvlf/toomanywatts/blob/main/docs/coach-evidence.md">Chaque règle de coaching</a> est écrite : d’une étude, d’une règle de pouce ou de notre propre choix.',

	cmp_h2: 'À côté des autres',
	cmp_th_app: 'App',
	cmp_th_price: 'Prix',
	cmp_th_for: 'Choisissez-la pour',
	cmp_th_tmw: 'Ce que fait Too Many Watts à la place',
	cmp_label_price: 'Prix',
	cmp_label_for: 'Choisissez-la pour',
	cmp_label_tmw: 'Too Many Watts',
	cmp_zwift_price: 'Environ 19,99 $ par mois',
	cmp_zwift_for: 'Mondes virtuels, courses et sorties de groupe',
	cmp_zwift_tmw: 'Pas de jeu : votre cible, votre puissance et le temps restant',
	cmp_tr_price: '21,99 $ par mois ou 209,99 $ par an',
	cmp_tr_for: 'Plans vélo adaptatifs dans ses propres apps',
	cmp_tr_tmw: 'Des plans gratuits, pour les coureurs, nageurs et rameurs aussi',
	cmp_strava_price: 'Gratuit, ou 10,99 € par mois ou 69,99 € par an',
	cmp_strava_for: 'Amis, clubs et segments',
	cmp_strava_tmw: 'Forme, heatmap et plan d’entraînement sans abonnement',
	cmp_tp_price: 'Gratuit, ou 19,95 $ par mois ou 134,99 $ par an',
	cmp_tp_for: 'Entraînement avec un coach humain',
	cmp_tp_tmw: 'Votre plan est inclus, pas vendu à part',
	cmp_iv_price: 'Gratuit, ou 4 $ par mois en supporter',
	cmp_iv_for: 'Analyse poussée sur tous vos appareils',
	cmp_iv_tmw: 'Pilote votre home trainer. Connectez les deux et utilisez les deux',
	cmp_credit:
		'Prix relevés sur le site de chaque app le 26 décembre 2026 ; ceux de Zwift viennent de la presse américaine. Ils peuvent différer dans votre pays. Tous les noms appartiennent à leurs propriétaires.',
	cmp_lacks_h3: 'Ce que vous ne trouverez pas ici',
	cmp_lacks_1: 'Mondes virtuels, courses ou amis à suivre',
	cmp_lacks_2: 'Un lien direct avec Garmin',
	cmp_lacks_3: 'Beaucoup d’entraînements de course à pied : il y en a 19',
	cmp_lacks_4: 'Home trainers et capteurs sur iPhone ou iPad',

	start_h2: 'Commencer',
	start_1_h3: 'Ouvrez-la',
	start_1_p:
		'Dans Chrome, Edge, Opera, Brave ou Samsung Internet, sur ordinateur ou téléphone Android.',
	start_1_p2_html:
		'Il y a aussi une <a href="https://github.com/tomvlf/toomanywatts/releases">version de test d’une app Android</a>. Les capteurs, et l’enregistrement avec l’écran éteint, n’y fonctionnent pas encore.',
	start_2_h3: 'Apportez vos activités',
	start_2_p:
		'Un export Strava, des fichiers FIT ou GPX, ou connectez Intervals.icu. Saisissez une séance de natation, ou partez de zéro.',
	start_3_h3: 'Choisissez un objectif',
	start_3_p: 'Et les jours où vous pouvez vous entraîner. Votre plan est prêt aussitôt.',
	start_4_h3: 'Appuyez sur Start',
	start_4_p:
		'Connectez votre home trainer et roulez. Pas de home trainer ? Votre téléphone enregistre aussi les sorties dehors.',

	ask_h2: 'Bon à savoir',
	ask_1_summary: 'Quels home trainers fonctionnent ?',
	ask_1_p:
		'Les home trainers et tapis de course qui parlent Bluetooth FTMS. C’est le cas de nombreux Tacx récents, parfois après une mise à jour du firmware. ANT+ ne fonctionne pas.',
	ask_2_summary: 'Fonctionne-t-elle sur iPhone ?',
	ask_2_p:
		'Pas avec un home trainer ni des capteurs : Safari ne peut pas atteindre les appareils Bluetooth. Utilisez un ordinateur ou un téléphone Android pour cela.',
	ask_3_summary: 'Où sont mes données ?',
	ask_3_p_html:
		'Dans votre navigateur, sur votre appareil. Si vous effacez les données du navigateur, vos sorties disparaissent : faites donc une sauvegarde de temps en temps, un fichier, dans les Réglages. Un nouvel appareil démarre vide jusqu’à ce que vous restauriez ce fichier. Plus d’infos dans la <a href="/privacy">notice de confidentialité</a>.',
	ask_4_summary: 'Y a-t-il de l’IA dedans ?',
	ask_4_p:
		'Le coach n’est pas une IA : il suit des règles fixes. Il y a un chat que vous pouvez activer avec votre propre clé Mistral. Votre question et les données d’entraînement nécessaires partent alors chez Mistral, et il dit ce qu’il a utilisé.',
	ask_5_summary: 'Est-ce un avis médical ?',
	ask_5_p:
		'Non. Si vous êtes malade, blessé ou incertain, demandez à un médecin avant de vous entraîner.',

	foot_note: 'Les écrans montrent des données d’exemple.',
	foot_aria: 'Plus',
	foot_privacy: 'Confidentialité',
	foot_source: 'Code source',
	foot_report: 'Signaler un problème'
};
