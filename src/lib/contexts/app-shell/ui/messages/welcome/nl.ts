// SPDX-License-Identifier: Apache-2.0
/**
 * @file The welcome page's words in Dutch. Must match the English contract exactly: the
 * TypeScript compiler fails the build when a key is missing, extra or has the wrong type.
 * Keys ending in _html carry reviewed inline markup and are injected raw.
 */

import type { Messages } from './en';

export const nl: Messages = {
	meta_title: 'Too Many Watts: weet wat je vandaag rijdt',
	meta_description:
		'Een gratis trainingsapp voor fietsen, hardlopen, zwemmen en roeien. Hij plant je seizoen, stuurt je smart trainer aan en laat zien hoe fit je bent. Geen account, en je gegevens blijven op je apparaat.',
	meta_og_title: 'Weet wat je vandaag rijdt',
	meta_og_description:
		'Too Many Watts plant je seizoen, stuurt je smart trainer aan en laat zien hoe fit je bent. Gratis, zonder account.',

	chrome_skip: 'Naar inhoud',
	chrome_nav_aria: 'Op deze pagina',
	chrome_nav_what: 'Wat hij doet',
	chrome_nav_compare: 'Vergelijk',
	chrome_nav_start: 'Aan de slag',
	chrome_open_app: 'Open de app',
	chrome_lang_aria: 'Taal',

	hero_h1: 'Weet wat je vandaag rijdt',
	hero_p:
		'Too Many Watts plant je seizoen, begeleidt je trainingen en laat zien hoe fit je bent. Gratis, geen account, en je gegevens blijven op je apparaat.',
	hero_alt_ride: 'Een rit in de app: 177 van 177 watt, interval 2 van 6, nog 35 seconden.',
	hero_alt_home:
		'De startpagina van de app: vandaag een zware rit van 1 uur 15 getekend als renner tussen de heuvels, de week, je vorm en je doel.',

	what_h2: 'Een weg naar je doel',
	what_p:
		'Kies een gran fondo, 100 km, een etappekoers, een halve marathon, een marathon, 1.500 m zwemmen, 3/5 km open water of een roeiwedstrijd van 2.000 m tot een halve marathon, en de dagen waarop je kunt trainen. Je krijgt elke week tot die dag, en de weg verandert als je training verandert.',
	what_note: 'Nog geen doel? Kies “Get fitter” (word fitter).',
	what_alt:
		'De coachpagina: een seizoen getekend als een weg omhoog naar een gran fondo over 73 dagen, met de zware rit van vandaag.',

	cal_h2: 'Bekijk de hele maand',
	cal_p:
		'Elke dag is een balk: hoe hoger, hoe langer de rit; de kleur is de inspanning, vol is gedaan en bleek is nog komen. Tik op een dag om zijn ritten te openen.',
	cal_alt:
		'De kalenderpagina: februari als raster van dagen, elk een balk waarvan de hoogte de lengte van de rit is en de kleur de inspanning, en de rit van de gekozen dag met zijn trainingsvorm.',

	ride_h2: 'Hij stuurt je trainer aan',
	ride_p:
		'Kies uit meer dan 3.400 trainingen en je smart trainer volgt elk interval. Of rijd een GPX-route of een van je eigen klimmen, en voel de helling.',
	ride_note: 'Hartslagbanden, vermogensmeters en cadanssensoren werken ook.',
	ride_alt:
		'Het ritsscherm: de training gewonden rond een wijzerplaat, het doel en je vermogen in het midden, en de resterende tijd in grote cijfers.',

	lib_h2: 'Vind je volgende training',
	lib_p:
		'Filter de bibliotheek op tijd en inspanning. Elke training is getekend in zijn vorm: de warming-up, de intervallen en de cooling-down, elke stap in de kleur van zijn zone. Zwemtrainingen gebruiken meters en rust, met een pagina met grote stappen die offline werkt. Roeitrainingen staan in minuten en watts.',
	lib_alt:
		'De bibliotheekpagina: trainingen van een uur tempo zoals 20 × 1 min en 3 × 12 min, elk getekend in intervallen, met een Start-knop ernaast.',

	fit_h2: 'Weet hoe fit je bent',
	fit_p:
		'Je fitheid, je frisheid en je vermogen, in één beeld en in gewone woorden. Elke activiteit telt, ook die van vóór je hier kwam.',
	fit_alt:
		'De atleetpagina: goed aan het trainen, moe en fitter wordend, met een FTP van 255 watt.',

	time_h2: 'De Tijdmachine',
	time_p:
		'Ben je beter dan vroeger? Zet vandaag naast elke dag uit je verleden: een jaar geleden, vorige maand of je beste dag ooit. Hij laat het verschil op vier manieren zien.',
	time_alt_numbers:
		'Nu sterker: zeven van de zeven cijfers zijn beter dan een jaar geleden, zoals FTP 255 tegen 232.',
	time_h3_numbers: 'Cijfers',
	time_p_numbers: 'Fitheid, uren, FTP en beste efforts, naast elkaar.',
	time_alt_climbs:
		'Mont Ventoux, 12:49 sneller: twee renners op de weg naar boven, die van vandaag voorop.',
	time_h3_climbs: 'Klimmen',
	time_p_climbs: 'Je rijdt jezelf omhoog op de Mont Ventoux. Voor lopers: een wedstrijd.',
	time_alt_power: 'Vermogen over 20 minuten: 262 watt vandaag, 241 een jaar geleden.',
	time_h3_power: 'Vermogen',
	time_p_power: 'Schuif naar elk moment en zie de watts die je won. Voor lopers: tempo.',
	time_alt_bottles: 'Nu fitter: de fles van vandaag is veel hoger dan die van een jaar geleden.',
	time_h3_bottles: 'Flessen',
	time_p_bottles: 'Een hogere fles is fitter, een vollere is frisser.',
	time_credit:
		'Klimtijden zijn schattingen uit je eigen cijfers. Vermogen over een tijd zonder beste effort ook.',

	climbs_h2: 'Hij vindt je klimmen',
	climbs_p:
		'Je hoeft niets te markeren. De app zoekt in elke rit met GPS en hoogte naar klimmen, ook in de ritten die je importeert, en klokt je op elk ervan.',
	climbs_dt_found: 'Gevonden',
	climbs_dd_found: 'Elke heuvel van 30 m stijgt of meer, minstens 300 m lang en 3% steil.',
	climbs_dt_named: 'Benaamd',
	climbs_dd_named:
		'Hij kent 2.407 benoemde klimmen in negen landen, van de Oude Kwaremont tot de Mont Ventoux. Een heuvel die hij niet kent, krijgt zijn naam van jou.',
	climbs_dt_compared: 'Vergeleken',
	climbs_dd_compared: 'Rijd hem opnieuw en je ziet al je tijden, met je beste gemarkeerd.',
	climbs_credit_html:
		'Klimgegevens © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-bijdragers</a> (ODbL); <a href="https://github.com/cycletrip/european-climbs-dataset">CycleTrip</a>, CC BY 4.0. Hoogtes: Copernicus EU-DEM.',
	climbs_alt_list:
		'De klimmenpagina: 15 van de 145 klimmen in de Vlaamse Ardennen gereden, op een kaart en in een lijst met beste tijden.',
	climbs_alt_detail:
		'Oude Kwaremont, 1,6 km aan 4,1%: een beste tijd van 4:55, en elke eerdere tijd met zijn datum.',

	act_h2: 'Elke activiteit, in detail',
	act_p:
		'De route op de kaart of de banen in het zwembad en de kerncijfers in één oogopslag, met elke klim, kilometer en beste effort eronder. Tik op een deel om het op de kaart en in de grafieken te zien.',
	act_alt:
		'De activiteitpagina: een rit door de Vlaamse Ardennen getekend op de kaart, met afstand, tijd, snelheid, hoogtemeters en vermogen in één oogopslag en de hoogtegrafiek eronder.',

	heat_h2: 'Zie je kaart groeien',
	heat_p:
		'Elke rit en run verlicht zijn wegen op de heatmap, helderder naar mate je er vaker komt. Druk op play en de maanden gaan voorbij, met de nieuwe wegen van elke maand in een eigen kleur.',
	heat_note: 'Tik op een weg om elke passage te zien.',
	heat_alt:
		'De heatmap in december 2026: 286 km wegen, waarvan 26 km nieuw, met een balk per maand.',

	why_h2: 'Waarom ermee rijden',
	why_dt_free: 'Gratis',
	why_dd_free_html:
		'Geen abonnement, geen advertenties. De code is <a href="https://github.com/tomvlf/toomanywatts">open source</a>.',
	why_dt_yours: 'Van jou',
	why_dd_yours: 'Je activiteiten staan opgeslagen op je apparaat. Wij kunnen ze niet zien.',
	why_dt_offline: 'Offline',
	why_dd_offline: 'Na het eerste bezoek werkt hij zonder internet, ook in de kelder.',
	why_dt_explained: 'Uitgelegd',
	why_dd_explained_html:
		'<a href="https://github.com/tomvlf/toomanywatts/blob/main/docs/coach-evidence.md">Elke coachregel</a> staat geschreven: uit een studie, een vuistregel of onze eigen keuze.',

	cmp_h2: 'Naast de anderen',
	cmp_th_app: 'App',
	cmp_th_price: 'Prijs',
	cmp_th_for: 'Kies hem voor',
	cmp_th_tmw: 'Wat Too Many Watts in plaats daarvan doet',
	cmp_label_price: 'Prijs',
	cmp_label_for: 'Kies hem voor',
	cmp_label_tmw: 'Too Many Watts',
	cmp_zwift_price: 'Ongeveer $19,99 per maand',
	cmp_zwift_for: 'Virtuele werelden, races en groepsritten',
	cmp_zwift_tmw: 'Geen spel: je doel, je vermogen en de resterende tijd',
	cmp_tr_price: '$21,99 per maand of $209,99 per jaar',
	cmp_tr_for: 'Adaptieve fietsplannen in zijn eigen apps',
	cmp_tr_tmw: 'Gratis plannen, en ook voor lopers, zwemmers en roeiers',
	cmp_strava_price: 'Gratis, of €10,99 per maand of €69,99 per jaar',
	cmp_strava_for: 'Vrienden, clubs en segmenten',
	cmp_strava_tmw: 'Fitheid, een heatmap en een trainingsplan zonder abonnement',
	cmp_tp_price: 'Gratis, of $19,95 per maand of $134,99 per jaar',
	cmp_tp_for: 'Trainen met een menselijke coach',
	cmp_tp_tmw: 'Je plan is inbegrepen, niet apart verkocht',
	cmp_iv_price: 'Gratis, of $4 per maand als supporter',
	cmp_iv_for: 'Diepgaande analyse op al je apparaten',
	cmp_iv_tmw: 'Stuurt je trainer aan. Koppel ze en gebruik beide',
	cmp_credit:
		'Prijzen van de eigen website van elke app op 26 december 2026; die van Zwift komen uit de Amerikaanse pers. Ze kunnen in jouw land verschillen. Alle namen horen bij hun eigenaren.',
	cmp_lacks_h3: 'Wat je hier niet vindt',
	cmp_lacks_1: 'Virtuele werelden, races of vrienden om te volgen',
	cmp_lacks_2: 'Een directe koppeling met Garmin',
	cmp_lacks_3: 'Veel looptrainingen: er zijn er 19',
	cmp_lacks_4: 'Trainers en sensoren op een iPhone of iPad',

	start_h2: 'Aan de slag',
	start_1_h3: 'Open hem',
	start_1_p:
		'In Chrome, Edge, Opera, Brave of Samsung Internet, op een computer of Android-telefoon.',
	start_1_p2_html:
		'Er is ook een <a href="https://github.com/tomvlf/toomanywatts/releases">testversie van een Android-app</a>. Sensoren, en opnemen met het scherm uit, werken daarin nog niet.',
	start_2_h3: 'Neem je activiteiten mee',
	start_2_p:
		'Een Strava-export, FIT- of GPX-bestanden, of koppel Intervals.icu. Typ een zwembeurt, of begin bij nul.',
	start_3_h3: 'Kies een doel',
	start_3_p: 'En de dagen waarop je kunt trainen. Je plan is meteen klaar.',
	start_4_h3: 'Druk op Start',
	start_4_p: 'Koppel je trainer en rijd. Geen trainer? Je telefoon neemt ritten buiten ook op.',

	ask_h2: 'Goed om te weten',
	ask_1_summary: 'Welke trainers werken?',
	ask_1_p:
		'Smart trainers en loopbanden die Bluetooth FTMS spreken. Veel nieuwere Tacx-trainers doen dat, sommige na een firmware-update. ANT+ werkt niet.',
	ask_2_summary: 'Werkt hij op een iPhone?',
	ask_2_p:
		'Niet met een trainer of sensoren: Safari kan geen Bluetooth-apparaten bereiken. Gebruik een computer of Android-telefoon daarvoor.',
	ask_3_summary: 'Waar zijn mijn gegevens?',
	ask_3_p_html:
		'In je browser, op je apparaat. Als je de gegevens van de browser wist, zijn je ritten weg: maak dus af en toe een back-up, één bestand, in Instellingen. Een nieuw apparaat start leeg tot je dat bestand herstelt. Meer in de <a href="/privacy">privacyverklaring</a>.',
	ask_4_summary: 'Zit er AI in?',
	ask_4_p:
		'De coach is geen AI: hij volgt vaste regels. Er is een chat die je kunt aanzetten met je eigen Mistral-sleutel. Je vraag en de trainingsgegevens die hij nodig heeft gaan dan naar Mistral, en hij zegt wat hij gebruikte.',
	ask_5_summary: 'Is dit medisch advies?',
	ask_5_p: 'Nee. Als je ziek, geblesseerd of onzeker bent, vraag dan een arts voordat je traint.',

	foot_note: 'De schermen tonen voorbeeldgegevens.',
	foot_aria: 'Meer',
	foot_privacy: 'Privacy',
	foot_source: 'Broncode',
	foot_report: 'Meld een probleem'
};
