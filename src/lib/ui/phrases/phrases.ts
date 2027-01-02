// SPDX-License-Identifier: Apache-2.0
/**
 * @file The English sentences that code below the pages writes and a page shows as they are: what
 * went wrong, what a check found, what the licence list says. Each with its French and Dutch.
 * `{1}` stands for a value; a translation may leave a value out.
 */

/** One sentence in English, French and Dutch. */
export type Phrase = readonly [en: string, fr: string, nl: string];

export const PHRASES: readonly Phrase[] = [
	// Location.
	[
		'GPS is unavailable in this browser or context. Use Chrome, Edge, Opera, Brave or Samsung Internet over HTTPS, or set Location to Indoor.',
		'Le GPS n’est pas disponible dans ce navigateur. Utilisez Chrome, Edge, Opera, Brave ou Samsung Internet en HTTPS, ou choisissez Intérieur comme lieu.',
		'Gps is niet beschikbaar in deze browser. Gebruik Chrome, Edge, Opera, Brave of Samsung Internet via HTTPS, of kies Binnen als locatie.'
	],
	[
		'GPS was not available during the ride, so no position can be recorded here. Finish and save keeps only the measurements without a track, or discard and choose Indoor.',
		'Le GPS n’était pas disponible pendant la sortie, donc aucune position n’a été enregistrée. Terminer et enregistrer garde seulement les mesures, sans tracé ; ou abandonnez et choisissez Intérieur.',
		'Gps was niet beschikbaar tijdens de rit, dus er is geen positie opgenomen. Stoppen en opslaan bewaart alleen de metingen, zonder route; of gooi de rit weg en kies Binnen.'
	],
	[
		'GPS is unavailable here, so no track can be recorded. Use a supported browser over HTTPS or set Location to Indoor to ride without GPS.',
		'Le GPS n’est pas disponible ici, donc aucun tracé ne peut être enregistré. Utilisez un navigateur compatible en HTTPS, ou choisissez Intérieur pour rouler sans GPS.',
		'Gps is hier niet beschikbaar, dus er kan geen route worden opgenomen. Gebruik een geschikte browser via HTTPS, of kies Binnen om zonder gps te rijden.'
	],
	[
		'Location was blocked during the ride, so the track stops here. Finish and save keeps what was recorded; allow location in the browser’s site settings before the next outdoor start.',
		'La position a été bloquée pendant la sortie, donc le tracé s’arrête ici. Terminer et enregistrer garde ce qui a été enregistré ; autorisez la position dans les réglages du site avant la prochaine sortie dehors.',
		'De locatie is tijdens de rit geblokkeerd, dus de route stopt hier. Stoppen en opslaan bewaart wat is opgenomen; sta de locatie toe in de site-instellingen van de browser voor je weer buiten start.'
	],
	[
		'Location is blocked for this site, so no track can be recorded. Allow it in the browser’s site settings and start again, or set Location to Indoor to record without GPS.',
		'La position est bloquée pour ce site, donc aucun tracé ne peut être enregistré. Autorisez-la dans les réglages du site et recommencez, ou choisissez Intérieur pour enregistrer sans GPS.',
		'De locatie is geblokkeerd voor deze site, dus er kan geen route worden opgenomen. Sta ze toe in de site-instellingen van de browser en start opnieuw, of kies Binnen om zonder gps op te nemen.'
	],
	[
		'No GPS position yet. Move to open sky and it will start recording, or discard this session and choose Indoor.',
		'Pas encore de position GPS. Allez à ciel ouvert et l’enregistrement commencera, ou abandonnez cette séance et choisissez Intérieur.',
		'Nog geen gps-positie. Ga naar open lucht en de opname begint, of gooi deze sessie weg en kies Binnen.'
	],
	[
		'No GPS position yet. Move to open sky and start again, or set Location to Indoor to record without GPS.',
		'Pas encore de position GPS. Allez à ciel ouvert et recommencez, ou choisissez Intérieur pour enregistrer sans GPS.',
		'Nog geen gps-positie. Ga naar open lucht en start opnieuw, of kies Binnen om zonder gps op te nemen.'
	],
	[
		'Location permission refused.',
		'L’accès à la position a été refusé.',
		'Toegang tot de locatie is geweigerd.'
	],
	['Location unavailable.', 'Position indisponible.', 'Locatie niet beschikbaar.'],
	[
		'Location timed out.',
		'La position se fait trop attendre.',
		'De locatie liet te lang op zich wachten.'
	],
	['Location was turned off.', 'La position a été désactivée.', 'De locatie is uitgezet.'],
	['GPS unavailable for this sport.', 'Pas de GPS pour ce sport.', 'Geen gps voor deze sport.'],
	[
		'This sport does not support GPS.',
		'Ce sport n’utilise pas le GPS.',
		'Deze sport gebruikt geen gps.'
	],
	[
		'No GPS fixes recorded. Check location permission.',
		'Aucune position GPS enregistrée. Vérifiez l’accès à la position.',
		'Geen gps-posities opgenomen. Controleer de toegang tot de locatie.'
	],
	['GPS recording stopped.', 'L’enregistrement GPS s’est arrêté.', 'De gps-opname is gestopt.'],
	[
		'The GPS worker failed. Stop and retry.',
		'Le GPS a cessé de fonctionner. Arrêtez et recommencez.',
		'De gps-opname is mislukt. Stop en probeer opnieuw.'
	],

	// Riding.
	[
		'Cannot keep the screen on:',
		'Impossible de garder l’écran allumé :',
		'Het scherm kan niet aan blijven:'
	],
	[
		'This browser cannot keep the screen on.',
		'Ce navigateur ne peut pas garder l’écran allumé.',
		'Deze browser kan het scherm niet aan houden.'
	],
	[
		'Cannot keep a recovery copy of this ride:',
		'Impossible de garder une copie de secours de cette sortie :',
		'Er kan geen reservekopie van deze rit worden bewaard:'
	],
	[
		'Part of an unsaved ride is unreadable and was left out.',
		'Une partie d’une sortie non enregistrée est illisible et a été laissée de côté.',
		'Een deel van een niet-opgeslagen rit is onleesbaar en is weggelaten.'
	],
	[
		'Connect a compatible device in Settings first.',
		'Connectez d’abord un appareil compatible dans les Réglages.',
		'Verbind eerst een geschikt apparaat in Instellingen.'
	],
	[
		'Could not reconnect {1}: {2} Use Connect a device.',
		'Impossible de reconnecter {1} : {2} Utilisez Connecter un appareil.',
		'{1} kon niet opnieuw verbinden: {2} Gebruik Apparaat verbinden.'
	],
	[
		'Timer unavailable. Stop and retry.',
		'Le chronomètre ne fonctionne pas. Arrêtez et recommencez.',
		'De timer werkt niet. Stop en probeer opnieuw.'
	],
	[
		'Wait for a recorded second before saving.',
		'Attendez une seconde d’enregistrement avant d’enregistrer.',
		'Wacht op een opgenomen seconde voor je opslaat.'
	],
	[
		'This ride has no recorded seconds to save.',
		'Cette sortie n’a aucune seconde enregistrée.',
		'Deze rit heeft geen opgenomen seconden om op te slaan.'
	],
	[
		'No gears to shift: virtual shifting is off for this ride.',
		'Pas de vitesses à changer : le changement de vitesse virtuel est désactivé pour cette sortie.',
		'Geen versnellingen: virtueel schakelen staat uit voor deze rit.'
	],
	[
		'That button works during a workout.',
		'Ce bouton fonctionne pendant une séance.',
		'Die knop werkt tijdens een workout.'
	],
	[
		'Harder and easier work on a course or during a workout.',
		'Plus dur et plus facile fonctionnent sur un parcours ou pendant une séance.',
		'Zwaarder en lichter werken op een parcours of tijdens een workout.'
	],
	['This step is about to end.', 'Cette étape est presque finie.', 'Deze stap is bijna voorbij.'],
	['The workout is already complete.', 'La séance est déjà terminée.', 'De workout is al klaar.'],
	[
		'Intensity stays between {1}% and {2}%.',
		'L’intensité reste entre {1} % et {2} %.',
		'De intensiteit blijft tussen {1}% en {2}%.'
	],
	[
		'Difficulty is a whole percentage from 0 to 100.',
		'La difficulté est un pourcentage entier de 0 à 100.',
		'De moeilijkheid is een heel percentage van 0 tot 100.'
	],
	[
		'Choose a gear from 1 to {1}.',
		'Choisissez une vitesse de 1 à {1}.',
		'Kies een versnelling van 1 tot {1}.'
	],
	[
		'ERG needs your FTP for this workout.',
		'Le mode ERG a besoin de votre FTP pour cette séance.',
		'ERG heeft je FTP nodig voor deze workout.'
	],
	[
		'FTP must be a positive number of watts.',
		'La FTP doit être un nombre positif de watts.',
		'FTP moet een positief aantal watt zijn.'
	],
	[
		'Virtual shifting needs your body weight. Enter it to start.',
		'Le changement de vitesse virtuel a besoin de votre poids. Saisissez-le pour commencer.',
		'Virtueel schakelen heeft je gewicht nodig. Vul het in om te starten.'
	],
	[
		'Enter a bike weight from {1} to {2} kg.',
		'Saisissez un poids de vélo de {1} à {2} kg.',
		'Vul een fietsgewicht in van {1} tot {2} kg.'
	],
	[
		'Enter the bike weight as a number of kilograms.',
		'Saisissez le poids du vélo en kilogrammes.',
		'Vul het fietsgewicht in als een aantal kilogram.'
	],
	[
		'This course has no profile to ride.',
		'Ce parcours n’a pas de profil à rouler.',
		'Dit parcours heeft geen profiel om te rijden.'
	],
	[
		'This part of the road is too short to ride.',
		'Ce bout de route est trop court pour être roulé.',
		'Dit stuk weg is te kort om te rijden.'
	],
	[
		'This route has no elevation to ride.',
		'Cet itinéraire n’a pas d’altitude à rouler.',
		'Deze route heeft geen hoogtes om te rijden.'
	],
	[
		'This route is too short to ride.',
		'Cet itinéraire est trop court.',
		'Deze route is te kort om te rijden.'
	],
	[
		'This activity has no GPS track to ride.',
		'Cette activité n’a pas de tracé GPS à rouler.',
		'Deze activiteit heeft geen gps-route om te rijden.'
	],
	[
		'This activity has no measured elevation to ride.',
		'Cette activité n’a pas d’altitude mesurée à rouler.',
		'Deze activiteit heeft geen gemeten hoogtes om te rijden.'
	],
	[
		'This climb has no measured elevation to ride.',
		'Cette ascension n’a pas d’altitude mesurée à rouler.',
		'Deze klim heeft geen gemeten hoogtes om te rijden.'
	],
	['Finish the ride first.', 'Terminez d’abord la sortie.', 'Maak eerst de rit af.'],
	['Finish your ride first.', 'Terminez d’abord votre sortie.', 'Maak eerst je rit af.'],

	// Devices.
	[
		'Wahoo KICKR (WCPS) is no longer supported. Connect it again as "Smart trainer, treadmill or rower (FTMS)": KICKR trainers from 2018 on speak FTMS after a firmware update.',
		'Wahoo KICKR (WCPS) n’est plus pris en charge. Reconnectez-le comme home trainer FTMS : les KICKR depuis 2018 parlent FTMS après une mise à jour.',
		'Wahoo KICKR (WCPS) wordt niet meer ondersteund. Verbind hem opnieuw als FTMS-trainer: KICKR-trainers vanaf 2018 spreken FTMS na een update.'
	],
	[
		'Tacx over FE-C is no longer supported. Connect it again as "Smart trainer, treadmill or rower (FTMS)": many newer Tacx trainers speak FTMS, some after a firmware update.',
		'Tacx via FE-C n’est plus pris en charge. Reconnectez-le comme home trainer FTMS : beaucoup de Tacx récents parlent FTMS, certains après une mise à jour.',
		'Tacx via FE-C wordt niet meer ondersteund. Verbind hem opnieuw als FTMS-trainer: veel nieuwere Tacx-trainers spreken FTMS, sommige na een update.'
	],
	[
		'Finding devices automatically needs Web Bluetooth. Use Chrome, Edge, Opera, Brave or Samsung Internet over HTTPS, or use Choose type.',
		'Trouver les appareils demande Web Bluetooth. Utilisez Chrome, Edge, Opera, Brave ou Samsung Internet en HTTPS, ou choisissez le type vous-même.',
		'Apparaten vinden vraagt Web Bluetooth. Gebruik Chrome, Edge, Opera, Brave of Samsung Internet via HTTPS, of kies zelf het type.'
	],
	[
		'Web Bluetooth is unavailable. Use Chrome, Edge, Opera, Brave or Samsung Internet over HTTPS.',
		'Web Bluetooth n’est pas disponible. Utilisez Chrome, Edge, Opera, Brave ou Samsung Internet en HTTPS.',
		'Web Bluetooth is niet beschikbaar. Gebruik Chrome, Edge, Opera, Brave of Samsung Internet via HTTPS.'
	],
	[
		'{1} could not be saved:',
		'{1} n’a pas pu être enregistré :',
		'{1} kon niet worden opgeslagen:'
	],
	[
		'The Bluetooth link was lost.',
		'La liaison Bluetooth est perdue.',
		'De Bluetooth-verbinding is verbroken.'
	],
	[
		'The device could not be reached.',
		'L’appareil est injoignable.',
		'Het apparaat is niet bereikbaar.'
	],
	['Simulated link lost.', 'Liaison simulée perdue.', 'Gesimuleerde verbinding verbroken.'],
	['Simulated trainer', 'Home trainer simulé', 'Gesimuleerde trainer'],
	['Unnamed device', 'Appareil sans nom', 'Naamloos apparaat'],
	[
		'The trainer does not support this command.',
		'Le home trainer ne connaît pas cette commande.',
		'De trainer kent deze opdracht niet.'
	],
	[
		'The trainer rejected the value.',
		'Le home trainer a refusé la valeur.',
		'De trainer weigerde de waarde.'
	],
	[
		'The trainer could not apply the command.',
		'Le home trainer n’a pas pu exécuter la commande.',
		'De trainer kon de opdracht niet uitvoeren.'
	],
	[
		'The trainer did not grant control.',
		'Le home trainer ne se laisse pas commander.',
		'De trainer laat zich niet bedienen.'
	],
	[
		'The trainer did not answer the command.',
		'Le home trainer n’a pas répondu à la commande.',
		'De trainer antwoordde niet op de opdracht.'
	],
	[
		'The trainer stopped answering commands. Reconnect it to control it again.',
		'Le home trainer ne répond plus. Reconnectez-le pour le commander à nouveau.',
		'De trainer antwoordt niet meer. Verbind hem opnieuw om hem te bedienen.'
	],
	[
		'The trainer did not respond.',
		'Le home trainer n’a pas répondu.',
		'De trainer antwoordde niet.'
	],
	[
		'This trainer cannot be controlled: it has no control point.',
		'Ce home trainer ne peut pas être commandé.',
		'Deze trainer kan niet worden bediend.'
	],
	[
		'The trainer gave control to something else. The next target asks for it back.',
		'Le home trainer obéit à un autre appareil. La prochaine cible reprend la main.',
		'De trainer luistert nu naar iets anders. Het volgende doel vraagt de bediening terug.'
	],
	['Live data continues.', 'Les mesures continuent.', 'De metingen lopen door.'],
	['Trainer minimum {1} W.', 'Minimum du home trainer : {1} W.', 'Minimum van de trainer: {1} W.'],
	['Trainer maximum {1} W.', 'Maximum du home trainer : {1} W.', 'Maximum van de trainer: {1} W.'],
	[
		'This machine cannot be set by the app.',
		'L’application ne peut pas régler cet appareil.',
		'De app kan dit apparaat niet instellen.'
	],

	[
		'No connected trainer supports {1}.',
		'Aucun home trainer connecté ne permet : {1}.',
		'Geen verbonden trainer ondersteunt: {1}.'
	],
	['{1} needs a number.', '{1} : saisissez un nombre.', '{1}: vul een getal in.'],
	['{1} must be between {2} and {3}.', '{1} : entre {2} et {3}.', '{1}: tussen {2} en {3}.'],
	['{1} requires increments of {2}.', '{1} : par pas de {2}.', '{1}: in stappen van {2}.'],
	['ERG target', 'Cible ERG', 'ERG-doel'],

	// Intervals.icu.
	[
		'Intervals.icu refused the API key. Check it in Settings there, then connect again.',
		'Intervals.icu a refusé la clé API. Vérifiez-la dans ses réglages, puis reconnectez.',
		'Intervals.icu weigerde de API-sleutel. Controleer die daar in de instellingen en verbind opnieuw.'
	],
	[
		'Intervals.icu no longer accepts this connection. Disconnect, then connect again.',
		'Intervals.icu n’accepte plus cette connexion. Déconnectez, puis reconnectez.',
		'Intervals.icu aanvaardt deze verbinding niet meer. Verbreek ze en verbind opnieuw.'
	],
	[
		'Intervals.icu waits until the ride ends.',
		'Intervals.icu attend la fin de la sortie.',
		'Intervals.icu wacht tot de rit voorbij is.'
	],
	[
		'Intervals.icu is unavailable offline.',
		'Intervals.icu n’est pas disponible hors ligne.',
		'Intervals.icu is offline niet beschikbaar.'
	],
	[
		'Cannot reach Intervals.icu. Check the connection and try again.',
		'Intervals.icu est injoignable. Vérifiez la connexion et réessayez.',
		'Intervals.icu is niet bereikbaar. Controleer de verbinding en probeer opnieuw.'
	],
	[
		'Intervals.icu did not answer in time. Try again later.',
		'Intervals.icu n’a pas répondu à temps. Réessayez plus tard.',
		'Intervals.icu antwoordde niet op tijd. Probeer later opnieuw.'
	],
	[
		'Intervals.icu is limiting requests.',
		'Intervals.icu limite les demandes.',
		'Intervals.icu beperkt het aantal aanvragen.'
	],
	[
		'Try again in a few minutes.',
		'Réessayez dans quelques minutes.',
		'Probeer over een paar minuten opnieuw.'
	],
	[
		'Intervals.icu asks to wait {1} s before the next request.',
		'Intervals.icu demande d’attendre {1} s.',
		'Intervals.icu vraagt om {1} s te wachten.'
	],
	[
		"Intervals.icu's daily request budget for this app is used up. Sync resumes tomorrow.",
		'Les demandes du jour à Intervals.icu sont épuisées. La synchronisation reprend demain.',
		'De aanvragen aan Intervals.icu voor vandaag zijn op. De synchronisatie gaat morgen verder.'
	],
	[
		'Intervals.icu does not know this athlete or activity.',
		'Intervals.icu ne connaît pas cet athlète ou cette activité.',
		'Intervals.icu kent deze atleet of activiteit niet.'
	],
	[
		'Intervals.icu answered with an error (HTTP {1}).',
		'Intervals.icu a répondu par une erreur (HTTP {1}).',
		'Intervals.icu antwoordde met een fout (HTTP {1}).'
	],
	[
		'OAuth sign-in is not configured on this deployment.',
		'La connexion par compte n’est pas disponible ici.',
		'Aanmelden met een account is hier niet beschikbaar.'
	],
	[
		'No Too Many Watts plan was found on the Intervals.icu calendar.',
		'Aucun plan Too Many Watts trouvé dans le calendrier d’Intervals.icu.',
		'Geen plan van Too Many Watts gevonden in de kalender van Intervals.icu.'
	],
	[
		'This activity is no longer stored on this device.',
		'Cette activité n’est plus sur cet appareil.',
		'Deze activiteit staat niet meer op dit toestel.'
	],
	[
		'Typed activities are not uploaded.',
		'Les activités saisies ne sont pas envoyées.',
		'Ingetypte activiteiten worden niet geüpload.'
	],
	[
		'Simulated rides are not uploaded.',
		'Les sorties simulées ne sont pas envoyées.',
		'Gesimuleerde ritten worden niet geüpload.'
	],
	[
		'This activity has no recorded samples to upload.',
		'Cette activité n’a pas de mesures à envoyer.',
		'Deze activiteit heeft geen metingen om te uploaden.'
	],

	// Imports.
	['Already imported.', 'Déjà importé.', 'Al geïmporteerd.'],
	['Already stored.', 'Déjà enregistré.', 'Al opgeslagen.'],
	['Deleted on this device.', 'Supprimé sur cet appareil.', 'Verwijderd op dit toestel.'],
	[
		'Recorded in this app and uploaded from it.',
		'Enregistré dans cette application et envoyé par elle.',
		'In deze app opgenomen en vanuit deze app geüpload.'
	],
	[
		'Strava activities cannot be downloaded through Intervals.icu.',
		'Les activités Strava ne peuvent pas être téléchargées par Intervals.icu.',
		'Strava-activiteiten kunnen niet via Intervals.icu worden gedownload.'
	],
	[
		'Only rides, runs, swims and rows are imported (this is {1}).',
		'Seuls le vélo, la course, la natation et l’aviron sont importés (ceci est {1}).',
		'Alleen fietsen, lopen, zwemmen en roeien worden geïmporteerd (dit is {1}).'
	],
	[
		'A manual entry without a recorded file.',
		'Une saisie manuelle sans fichier enregistré.',
		'Een handmatige invoer zonder opgenomen bestand.'
	],
	[
		'The activity was not stored.',
		'L’activité n’a pas été enregistrée.',
		'De activiteit is niet opgeslagen.'
	],
	[
		'Stored, but dated {1}, which cannot be right. It does not count towards fitness or the coach.',
		'Enregistré, mais daté du {1}, ce qui est impossible. L’activité ne compte pas pour la forme ni pour le coach.',
		'Opgeslagen, maar met datum {1}, wat niet kan kloppen. Ze telt niet mee voor je conditie of de coach.'
	],
	[
		'The FIT file has no samples.',
		'Le fichier FIT n’a pas de mesures.',
		'Het FIT-bestand heeft geen metingen.'
	],
	[
		'The GPX file has no track points.',
		'Le fichier GPX n’a pas de points de tracé.',
		'Het GPX-bestand heeft geen routepunten.'
	],
	[
		'The archive has no activities.csv file.',
		'L’archive n’a pas de fichier activities.csv.',
		'Het archief heeft geen bestand activities.csv.'
	],
	['Invalid GPX document.', 'Fichier GPX non valide.', 'Ongeldig GPX-bestand.'],
	[
		'GPX has no supported path.',
		'Le fichier GPX n’a pas de tracé utilisable.',
		'Het GPX-bestand heeft geen bruikbare route.'
	],
	[
		'Unsupported activity file:',
		'Type de fichier non pris en charge :',
		'Niet-ondersteund bestand:'
	],
	['Give the route a name.', 'Donnez un nom à l’itinéraire.', 'Geef de route een naam.'],
	[
		'This route is no longer stored.',
		'Cet itinéraire n’est plus enregistré.',
		'Deze route is niet meer opgeslagen.'
	],

	// Thresholds and their estimates.
	[
		'FTP must be from 30 to 2500 W.',
		'La FTP doit être entre 30 et 2500 W.',
		'FTP moet tussen 30 en 2500 W liggen.'
	],
	[
		'Threshold pace must be from 1:00 to 30:00 per km.',
		'L’allure seuil doit être entre 1:00 et 30:00 par km.',
		'Het drempeltempo moet tussen 1:00 en 30:00 per km liggen.'
	],
	[
		'Threshold heart rate must be from 60 to 250 bpm.',
		'La fréquence cardiaque seuil doit être entre 60 et 250 bpm.',
		'De drempelhartslag moet tussen 60 en 250 bpm liggen.'
	],
	[
		'Body weight must be from 30 to 250 kg.',
		'Le poids doit être entre 30 et 250 kg.',
		'Het gewicht moet tussen 30 en 250 kg liggen.'
	],
	[
		'CSS must be from 0:50 to 4:00 per 100 m.',
		'La CSS doit être entre 0:50 et 4:00 par 100 m.',
		'CSS moet tussen 0:50 en 4:00 per 100 m liggen.'
	],
	[
		'Choose a valid start date.',
		'Choisissez une date de début valable.',
		'Kies een geldige begindatum.'
	],
	[
		'Choose today or an earlier date.',
		'Choisissez aujourd’hui ou une date passée.',
		'Kies vandaag of een eerdere datum.'
	],
	['Enter at least one threshold.', 'Saisissez au moins un seuil.', 'Vul minstens één drempel in.'],
	[
		'This threshold entry no longer exists.',
		'Cette valeur de seuil n’existe plus.',
		'Deze drempelwaarde bestaat niet meer.'
	],
	[
		'Estimate FTP again once the analysis has finished.',
		'Estimez à nouveau la FTP quand l’analyse est terminée.',
		'Schat je FTP opnieuw als de analyse klaar is.'
	],
	[
		'{1} ride is not analyzed yet.',
		'{1} sortie n’est pas encore analysée.',
		'{1} rit is nog niet geanalyseerd.'
	],
	[
		'{1} rides are not analyzed yet.',
		'{1} sorties ne sont pas encore analysées.',
		'{1} ritten zijn nog niet geanalyseerd.'
	],
	[
		'CSS needs your best 200 m and 400 m in the last 90 days.',
		'La CSS demande vos meilleurs 200 m et 400 m des 90 derniers jours.',
		'CSS heeft je beste 200 m en 400 m van de laatste 90 dagen nodig.'
	],
	[
		'Your best swims do not show two hard efforts. Swim 400 m and 200 m as fast as you can, with rest in between.',
		'Vos meilleures nages ne montrent pas deux efforts durs. Nagez 400 m et 200 m aussi vite que possible, avec du repos entre les deux.',
		'Je beste zwemtijden tonen geen twee zware inspanningen. Zwem 400 m en 200 m zo snel als je kunt, met rust ertussen.'
	],
	[
		'Heart rate at FTP needs an FTP.',
		'La fréquence cardiaque à FTP demande une FTP.',
		'Voor de hartslag op FTP is een FTP nodig.'
	],
	[
		'Heart rate at threshold pace needs a threshold pace.',
		'La fréquence cardiaque à l’allure seuil demande une allure seuil.',
		'Voor de hartslag op drempeltempo is een drempeltempo nodig.'
	],
	[
		'{1} needs {2} steady 5-minute stretches with heart rate in the last {3} days; found {4}.',
		'Il faut {2} passages réguliers de 5 minutes avec fréquence cardiaque dans les {3} derniers jours ; il y en a {4}.',
		'Er zijn {2} gelijkmatige stukken van 5 minuten met hartslag nodig in de laatste {3} dagen; er zijn er {4}.'
	],
	[
		'Your steadiest stretches reach {1} W, under {2}% of your {3} W FTP.',
		'Vos passages réguliers atteignent {1} W, moins de {2} % de votre FTP de {3} W.',
		'Je gelijkmatige stukken halen {1} W, minder dan {2}% van je FTP van {3} W.'
	],
	[
		'None of your steady stretches is faster than {1} hill-adjusted, {2}% of threshold speed.',
		'Aucun passage régulier n’est plus rapide que {1} corrigé du relief, {2} % de la vitesse seuil.',
		'Geen van je gelijkmatige stukken is sneller dan {1} gecorrigeerd voor heuvels, {2}% van je drempelsnelheid.'
	],
	[
		'Add a few steady tempo or threshold blocks.',
		'Ajoutez quelques blocs réguliers au tempo ou au seuil.',
		'Doe een paar gelijkmatige tempo- of drempelblokken.'
	],
	[
		'Your steady stretches are all at about the same effort, so {1} cannot be read from them.',
		'Vos passages réguliers sont tous à peu près au même effort, donc rien ne peut en être déduit.',
		'Je gelijkmatige stukken zijn allemaal ongeveer even zwaar, dus er is niets uit af te lezen.'
	],
	[
		'Heart rate does not follow your effort closely enough (r² {1}, at least {2} needed); a sensor problem or very different conditions are likely.',
		'La fréquence cardiaque ne suit pas assez votre effort (r² {1}, au moins {2} requis) ; sans doute un problème de capteur ou des conditions très différentes.',
		'De hartslag volgt je inspanning niet goed genoeg (r² {1}, minstens {2} nodig); waarschijnlijk een sensorprobleem of heel andere omstandigheden.'
	],
	[
		'No 20 continuous minutes of heart rate in the last {1} days.',
		'Pas 20 minutes de suite avec fréquence cardiaque dans les {1} derniers jours.',
		'Geen 20 minuten hartslag na elkaar in de laatste {1} dagen.'
	],
	[
		'Critical speed needs your best pace for at least two of 5, 10 and 20 minutes in the last {1} days; found {2}.',
		'La vitesse critique demande votre meilleure allure sur au moins deux durées parmi 5, 10 et 20 minutes dans les {1} derniers jours.',
		'Voor de kritische snelheid is je beste tempo over minstens twee van 5, 10 en 20 minuten nodig in de laatste {1} dagen.'
	],
	[
		'Your best 5- to 20-minute paces are too close together to show a hard effort (D′ {1} m, at least {2} m expected). Run the 30-minute test or a hard race, then try again.',
		'Vos meilleures allures de 5 à 20 minutes sont trop proches pour montrer un effort dur (D′ {1} m, au moins {2} m attendus). Faites le test de 30 minutes ou une course dure, puis réessayez.',
		'Je beste tempo’s over 5 tot 20 minuten liggen te dicht bij elkaar voor een zware inspanning (D′ {1} m, minstens {2} m verwacht). Loop de test van 30 minuten of een zware wedstrijd en probeer opnieuw.'
	],
	[
		'Your best efforts imply an implausible D′ of {1} m (at most {2} m); a GPS error or a mixed-up activity is likely.',
		'Vos meilleurs efforts donnent un D′ peu plausible de {1} m (au plus {2} m) ; sans doute une erreur GPS ou une activité mal classée.',
		'Je beste inspanningen geven een onwaarschijnlijke D′ van {1} m (hoogstens {2} m); waarschijnlijk een gps-fout of een verkeerde activiteit.'
	],
	[
		'This run has no 30 continuous minutes of pace.',
		'Cette course n’a pas 30 minutes d’allure de suite.',
		'Deze loop heeft geen 30 minuten tempo na elkaar.'
	],
	[
		'{1} is outside the plausible range.',
		'{1} : valeur peu plausible.',
		'{1}: geen aannemelijke waarde.'
	],
	['The estimated pace of {1} s/km', 'Allure estimée de {1} s/km', 'Geschat tempo van {1} s/km'],
	[
		'Its 30-minute pace of {1} s/km',
		'Allure sur 30 minutes de {1} s/km',
		'Tempo over 30 minuten van {1} s/km'
	],
	['The estimated heart rate', 'Fréquence cardiaque estimée', 'Geschatte hartslag'],
	['The estimated pace', 'Allure estimée', 'Geschat tempo'],
	['The estimated CSS', 'CSS estimée', 'Geschatte CSS'],

	// Activities and climbs.
	['Activity not found.', 'Activité introuvable.', 'Activiteit niet gevonden.'],
	[
		'This activity no longer exists.',
		'Cette activité n’existe plus.',
		'Deze activiteit bestaat niet meer.'
	],
	[
		'This activity is no longer stored.',
		'Cette activité n’est plus enregistrée.',
		'Deze activiteit is niet meer opgeslagen.'
	],
	[
		'This climb is not on this device.',
		'Cette ascension n’est pas sur cet appareil.',
		'Deze klim staat niet op dit toestel.'
	],
	[
		'This climb is no longer stored.',
		'Cette ascension n’est plus enregistrée.',
		'Deze klim is niet meer opgeslagen.'
	],
	[
		'This climb is no longer in the list of climbs.',
		'Cette ascension n’est plus dans la liste.',
		'Deze klim staat niet meer in de lijst.'
	],
	[
		'Enter a name for the climb.',
		'Saisissez un nom pour l’ascension.',
		'Vul een naam in voor de klim.'
	],
	['Use at most {1} characters.', 'Au plus {1} caractères.', 'Hoogstens {1} tekens.'],
	[
		'The name is saved, but not yet on every ride:',
		'Le nom est enregistré, mais pas encore sur chaque sortie :',
		'De naam is opgeslagen, maar nog niet bij elke rit:'
	],
	[
		'The climb catalog is unavailable ({1}).',
		'Le catalogue des ascensions n’est pas disponible ({1}).',
		'De lijst met klimmen is niet beschikbaar ({1}).'
	],
	[
		'Named-climb catalog unavailable ({1}). Connect once to load it.',
		'Le catalogue des ascensions n’est pas disponible ({1}). Connectez-vous une fois pour le charger.',
		'De lijst met klimmen is niet beschikbaar ({1}). Ga één keer online om hem te laden.'
	],
	[
		'The climbs could not be prepared.',
		'Les ascensions n’ont pas pu être préparées.',
		'De klimmen konden niet worden voorbereid.'
	],
	[
		'The heights of this climb are unknown.',
		'Le profil de cette ascension est inconnu.',
		'De hoogtes van deze klim zijn onbekend.'
	],
	['The map was closed.', 'La carte a été fermée.', 'De kaart is gesloten.'],
	[
		'The map worker failed.',
		'La carte n’a pas pu être dessinée.',
		'De kaart kon niet worden getekend.'
	],
	[
		'Nobody swims that fast. Check the distance and the time.',
		'Personne ne nage aussi vite. Vérifiez la distance et le temps.',
		'Niemand zwemt zo snel. Controleer de afstand en de tijd.'
	],
	[
		'A swim cannot be in the future.',
		'Une nage ne peut pas être dans le futur.',
		'Een zwemtraining kan niet in de toekomst liggen.'
	],
	[
		'This swim already came in from your watch.',
		'Cette nage est déjà arrivée de votre montre.',
		'Deze zwemtraining kwam al binnen van je horloge.'
	],
	[
		'Answer at least one wellness question.',
		'Répondez à au moins une question.',
		'Beantwoord minstens één vraag.'
	],

	// Workouts.
	['Workout not found.', 'Séance introuvable.', 'Workout niet gevonden.'],
	['Add at least one step.', 'Ajoutez au moins une étape.', 'Voeg minstens één stap toe.'],
	[
		'Enter a duration greater than zero.',
		'Saisissez une durée supérieure à zéro.',
		'Vul een duur groter dan nul in.'
	],
	[
		'Enter a workout name and ID.',
		'Saisissez un nom de séance.',
		'Vul een naam voor de workout in.'
	],
	[
		'Enter positive whole watts.',
		'Saisissez des watts entiers et positifs.',
		'Vul hele, positieve watts in.'
	],
	[
		'Enter positive whole heart rates, lowest first.',
		'Saisissez des fréquences entières et positives, la plus basse d’abord.',
		'Vul hele, positieve hartslagen in, de laagste eerst.'
	],
	[
		'Enter positive paces as m:ss, fastest first.',
		'Saisissez les allures en m:ss, la plus rapide d’abord.',
		'Vul tempo’s in als m:ss, het snelste eerst.'
	],
	[
		'Enter a positive percentage of CSS.',
		'Saisissez un pourcentage positif de la CSS.',
		'Vul een positief percentage van CSS in.'
	],
	[
		'Enter a positive whole distance in metres.',
		'Saisissez une distance entière et positive en mètres.',
		'Vul een hele, positieve afstand in meter in.'
	],
	[
		'Relative targets must be a positive % of threshold.',
		'Les cibles relatives doivent être un % positif du seuil.',
		'Relatieve doelen moeten een positief % van de drempel zijn.'
	],
	[
		'Workout library is unavailable ({1}). Connect once to load it.',
		'La bibliothèque n’est pas disponible ({1}). Connectez-vous une fois pour la charger.',
		'De bibliotheek is niet beschikbaar ({1}). Ga één keer online om ze te laden.'
	],

	// The calendar and the plan.
	['That is not a valid day.', 'Ce jour n’est pas valable.', 'Dat is geen geldige dag.'],
	['That day is over.', 'Ce jour est passé.', 'Die dag is voorbij.'],
	[
		'That day is outside your plan.',
		'Ce jour est hors de votre plan.',
		'Die dag valt buiten je plan.'
	],
	[
		'The goal must be 1 to 366 days after the plan start.',
		'L’objectif doit être 1 à 366 jours après le début du plan.',
		'Het doel moet 1 tot 366 dagen na het begin van het plan liggen.'
	],
	[
		'Only one training day can be the longest.',
		'Un seul jour d’entraînement peut être le plus long.',
		'Maar één trainingsdag kan de langste zijn.'
	],
	[
		'No training days remain before the goal.',
		'Il ne reste aucun jour d’entraînement avant l’objectif.',
		'Er zijn geen trainingsdagen meer voor het doel.'
	],
	[
		'No days remain to replan before the goal.',
		'Il ne reste aucun jour à planifier avant l’objectif.',
		'Er zijn geen dagen meer om te plannen voor het doel.'
	],
	['Grows fast:', 'Progression rapide :', 'Groeit snel:'],
	[
		'weekly time up to {1} a week (limit {2})',
		'temps hebdomadaire jusqu’à {1} de plus par semaine (limite {2})',
		'weektijd tot {1} meer per week (grens {2})'
	],
	[
		'longest session up to {1} (limit {2})',
		'plus longue séance jusqu’à {1} de plus (limite {2})',
		'langste sessie tot {1} meer (grens {2})'
	],
	[
		'Calendar gap: {1} selected weekdays cannot reach the required {2} min/week. Consider selecting more days.',
		'Les {1} jours choisis ne permettent pas les {2} min par semaine nécessaires. Choisissez plus de jours.',
		'Met de {1} gekozen dagen haal je de nodige {2} min per week niet. Kies meer dagen.'
	],
	[
		'{1} phase template; this is a planning heuristic, not a prediction.',
		'Les phases suivent une règle de planification, pas une prédiction.',
		'De fasen volgen een planningsregel, geen voorspelling.'
	],
	[
		'Weekly volume is capped at {1} minutes by {2}.',
		'Le volume hebdomadaire est limité à {1} minutes.',
		'Het weekvolume is begrensd op {1} minuten.'
	],
	[
		'Projected volume and known TSS may grow at most {1}% above the prior four-week envelope. A progression limit, not an injury threshold: weekly increase rules such as the 10% rule are weakly supported.',
		'Le volume et le TSS connu augmentent d’au plus {1} % par rapport aux quatre semaines précédentes. C’est une limite de progression, pas un seuil de blessure : les règles comme celle des 10 % sont peu étayées.',
		'Het volume en de bekende TSS groeien hoogstens {1}% boven de vorige vier weken. Een grens voor de opbouw, geen blessuregrens: regels zoals de 10%-regel zijn zwak onderbouwd.'
	],
	[
		'Hard sessions are separated by at least two calendar days, including across weeks.',
		'Les séances difficiles sont séparées d’au moins deux jours, aussi d’une semaine à l’autre.',
		'Tussen zware sessies zitten minstens twee dagen, ook over weken heen.'
	],
	[
		'Training support, not medical advice or a guarantee of performance or injury prevention.',
		'Une aide à l’entraînement, pas un avis médical ni une garantie de performance ou contre les blessures.',
		'Hulp bij het trainen, geen medisch advies en geen garantie op prestaties of tegen blessures.'
	],
	[
		'Available/requested volume is below the {1} tier minimum ({2} minutes). The plan does not promise the goal is achievable.',
		'Le volume disponible est sous le minimum de ce niveau ({2} minutes). Le plan ne promet pas que l’objectif est atteignable.',
		'Het beschikbare volume ligt onder het minimum van dit niveau ({2} minuten). Het plan belooft niet dat het doel haalbaar is.'
	],
	[
		"{1}: no or very low activity in the last four weeks; replanning restarts from {2} min a week, or from the plan's own first week when that was less.",
		'{1} : peu ou pas d’activité ces quatre dernières semaines ; le plan reprend à {2} min par semaine, ou à sa première semaine si elle était plus courte.',
		'{1}: weinig of geen activiteit in de laatste vier weken; het plan herbegint vanaf {2} min per week, of vanaf de eerste week als die korter was.'
	],
	[
		'Sport-specific calibration or recent dated training evidence is missing or stale. Use easy sessions, low confidence and a conservative starting ceiling of 90 minutes; missing data does not prove rest.',
		'Il manque des seuils ou un entraînement récent pour ce sport. Le plan commence par des séances faciles, 90 minutes au plus ; des données manquantes ne prouvent pas le repos.',
		'Er ontbreken drempels of recente trainingen voor deze sport. Het plan begint met makkelijke sessies, hoogstens 90 minuten; ontbrekende gegevens bewijzen geen rust.'
	],
	[
		'{1} threshold pace is an estimate the athlete reviewed (critical speed or a 30-minute test), not a lab test; confidence stays medium at most.',
		'L’allure seuil est une estimation que vous avez vérifiée, pas un test en laboratoire ; la confiance reste moyenne au plus.',
		'Het drempeltempo is een schatting die je hebt nagekeken, geen labtest; het vertrouwen blijft hoogstens gemiddeld.'
	],
	[
		'Less than 21 days remain: do not compress hard build work into the available days.',
		'Il reste moins de 21 jours : ne tassez pas le travail dur dans les jours disponibles.',
		'Er blijven minder dan 21 dagen: prop geen zwaar opbouwwerk in de dagen die er zijn.'
	],
	[
		'The athlete marked one training day (weekday {1}, {2} min at most) as the day that can be the longest: every week plans it after the other days and gives it the longest whole workout that fits the minutes they leave, within its own availability and the session spike cap. A preference, not a promise: no other day is shortened to make it so.',
		'Un jour ({2} min au plus) peut être le plus long : il reçoit la plus longue séance qui tient dans les minutes restantes. Une préférence, pas une promesse.',
		'Eén dag (hoogstens {2} min) mag de langste zijn: die krijgt de langste workout die in de overblijvende minuten past. Een voorkeur, geen belofte.'
	],
	[
		'Calibrated catalog: prefer the phase emphasis (base endurance, build sweet spot/threshold, peak VO2/threshold, recovery and taper easy), alternate hard emphasis and rotate workouts of similar length. Fitness tests are never scheduled automatically.',
		'Les séances suivent la phase et varient : endurance, puis sweet spot et seuil, puis VO2 et seuil. Les tests ne sont jamais prévus automatiquement.',
		'De workouts volgen de fase en wisselen af: duur, dan sweet spot en drempel, dan VO2 en drempel. Testen worden nooit vanzelf ingepland.'
	],

	// What the coach's checks found.
	[
		'Yesterday’s comparison needs complete recording coverage and compatible measured and planned load for each sport.',
		'Comparer hier demande des enregistrements complets et une charge mesurée et prévue pour chaque sport.',
		'Om gisteren te vergelijken zijn volledige opnames nodig, met gemeten en geplande belasting voor elke sport.'
	],
	[
		'Today’s comparison needs compatible measured and planned load for each sport; complete coverage is needed to clear it.',
		'Comparer aujourd’hui demande une charge mesurée et prévue pour chaque sport, et des enregistrements complets.',
		'Om vandaag te vergelijken zijn gemeten en geplande belasting voor elke sport nodig, en volledige opnames.'
	],
	[
		"Yesterday’s {1} exceeded {2} times the greater of planned daily load and one seventh of the containing week's TSS target, or of its scheduled load without a target.",
		'La charge d’hier a dépassé {2} fois la charge prévue pour ce jour, ou un septième de celle de la semaine.',
		'De belasting van gisteren was meer dan {2} keer de geplande belasting van die dag, of een zevende van die van de week.'
	],
	[
		"Today’s recorded {1} exceeded {2} times the greater of planned daily load and one seventh of the containing week's TSS target, or of its scheduled load without a target.",
		'La charge d’aujourd’hui a dépassé {2} fois la charge prévue pour ce jour, ou un septième de celle de la semaine.',
		'De belasting van vandaag is meer dan {2} keer de geplande belasting van die dag, of een zevende van die van de week.'
	],
	[
		'At least {1} minutes above {2}% of threshold (Z5-Z7 minutes where a session has only zones) in the last 48 hours meets the {3}-minute limit.',
		'Au moins {1} minutes au-dessus de {2} % du seuil ces 48 dernières heures ; la limite est de {3} minutes.',
		'Minstens {1} minuten boven {2}% van de drempel in de laatste 48 uur; de grens is {3} minuten.'
	],
	[
		'Complete 48-hour coverage and zone measurements are needed to clear the check.',
		'Ce contrôle demande 48 heures complètes avec des mesures de zones.',
		'Deze controle heeft 48 volledige uren met zonemetingen nodig.'
	],
	[
		'Polarization comparison requires explicit plan targets and measured zone totals.',
		'La polarisation demande des objectifs dans le plan et des zones mesurées.',
		'Voor polarisatie zijn doelen in het plan en gemeten zones nodig.'
	],
	[
		'Measured zone distribution (Z1-Z2 {1}%, Z4+ {2}%) breached plan targets (Z1-Z2 {3}%, Z4+ {4}%).',
		'La répartition mesurée (Z1-Z2 {1} %, Z4+ {2} %) s’écarte du plan (Z1-Z2 {3} %, Z4+ {4} %).',
		'De gemeten verdeling (Z1-Z2 {1}%, Z4+ {2}%) wijkt af van het plan (Z1-Z2 {3}%, Z4+ {4}%).'
	],
	[
		'Previous-plan-week comparison requires complete coverage and compatible measured and positive planned load for each sport.',
		'Comparer la semaine passée demande des enregistrements complets et une charge mesurée et prévue pour chaque sport.',
		'Om vorige week te vergelijken zijn volledige opnames nodig, met gemeten en geplande belasting voor elke sport.'
	],
	[
		'Previous-plan-week {1} exceeded {2} times planned load. This keeps training near the plan; it is not an injury predictor, since week-to-week change was not associated with running injuries (Frandsen et al. 2025) and acute:chronic ratios lack supporting evidence (Impellizzeri et al. 2020).',
		'La charge de la semaine passée a dépassé {2} fois la charge prévue. Ce contrôle garde l’entraînement près du plan ; il ne prédit pas les blessures (Frandsen et al. 2025, Impellizzeri et al. 2020).',
		'De belasting van vorige week was meer dan {2} keer de geplande. Deze controle houdt je training bij het plan; ze voorspelt geen blessures (Frandsen et al. 2025, Impellizzeri et al. 2020).'
	],
	[
		'Training monotony requires fourteen complete days and positive measured load.',
		'La monotonie demande quatorze jours complets et une charge mesurée.',
		'Voor monotonie zijn veertien volledige dagen en gemeten belasting nodig.'
	],
	[
		'Training monotony requires at least two days of measured load.',
		'La monotonie demande au moins deux jours de charge mesurée.',
		'Voor monotonie zijn minstens twee dagen gemeten belasting nodig.'
	],
	[
		'Training monotony is undefined when measured load is zero for the full period.',
		'La monotonie n’existe pas sans aucune charge mesurée.',
		'Monotonie bestaat niet zonder gemeten belasting.'
	],
	[
		'Fourteen complete calendar days of compatible {1} load are required to evaluate training monotony and strain.',
		'La monotonie et la contrainte demandent quatorze jours complets de charge mesurée ({1}).',
		'Voor monotonie en strain zijn veertien volledige dagen gemeten belasting nodig ({1}).'
	],
	[
		'{1}: Foster daily-load monotony over the prior {2} days exceeded {3}.',
		'{1} : la monotonie de la charge sur les {2} derniers jours a dépassé {3}.',
		'{1}: de monotonie van de belasting over de laatste {2} dagen was hoger dan {3}.'
	],
	[
		'{1}: strain {2} (weekly load {3} × monotony {4}) over the prior 14 days. It changes nothing.',
		'{1} : contrainte {2} (charge hebdomadaire {3} × monotonie {4}) sur les 14 derniers jours. Cela ne change rien.',
		'{1}: strain {2} (weekbelasting {3} × monotonie {4}) over de laatste 14 dagen. Dit verandert niets.'
	],
	[
		"Needs today's soreness answer.",
		'Il manque votre réponse du jour sur les courbatures.',
		'Je antwoord van vandaag over spierpijn ontbreekt.'
	],
	[
		'Soreness {1} (1-7) meets the {2} threshold.',
		'Courbatures {1} sur 7 ; la limite est {2}.',
		'Spierpijn {1} op 7; de grens is {2}.'
	],
	[
		'Hooper load requires all four wellness items.',
		'Le score de bien-être demande les quatre réponses.',
		'Voor de welzijnsscore zijn alle vier de antwoorden nodig.'
	],
	[
		'Hooper load {1} meets the {2} threshold.',
		'Score de bien-être {1} ; la limite est {2}.',
		'Welzijnsscore {1}; de grens is {2}.'
	],
	[
		'HRV needs {1} morning readings in {2} days; {3} found.',
		'La VFC demande {1} mesures du matin en {2} jours ; il y en a {3}.',
		'Voor HRV zijn {1} ochtendmetingen in {2} dagen nodig; er zijn er {3}.'
	],
	[
		'HRV needs {1} readings in the last 7 days; {2} found.',
		'La VFC demande {1} mesures ces 7 derniers jours ; il y en a {2}.',
		'Voor HRV zijn {1} metingen in de laatste 7 dagen nodig; er zijn er {2}.'
	],
	[
		'The newest HRV reading is older than {1} days.',
		'La dernière mesure de VFC a plus de {1} jours.',
		'De laatste HRV-meting is ouder dan {1} dagen.'
	],
	[
		'The 7-day mean ln rMSSD ({1}) is more than half a robust standard deviation below the {2}-reading 60-day median ({3} ± {4}, MAD-based).',
		'La moyenne sur 7 jours de ln rMSSD ({1}) est nettement sous votre médiane sur 60 jours ({3} ± {4}, {2} mesures).',
		'Het 7-daagse gemiddelde van ln rMSSD ({1}) ligt duidelijk onder je mediaan over 60 dagen ({3} ± {4}, {2} metingen).'
	],
	[
		'Three-day mean session-RPE requires complete recording coverage and a measured RPE for every recording in the period.',
		'L’effort moyen sur trois jours demande des enregistrements complets et une note d’effort pour chaque séance.',
		'Voor de gemiddelde inspanning over drie dagen zijn volledige opnames en een score voor elke sessie nodig.'
	],
	[
		'Three-day mean session-RPE is {1} (at least {2}).',
		'L’effort moyen sur trois jours est de {1} (limite {2}).',
		'De gemiddelde inspanning over drie dagen is {1} (grens {2}).'
	],

	// The chat.
	[
		'AI is unavailable during a ride.',
		'L’IA n’est pas disponible pendant une sortie.',
		'AI is niet beschikbaar tijdens een rit.'
	],
	[
		'AI waits until the ride ends.',
		'L’IA attend la fin de la sortie.',
		'AI wacht tot de rit voorbij is.'
	],
	[
		'Mistral is unavailable offline.',
		'Mistral n’est pas disponible hors ligne.',
		'Mistral is offline niet beschikbaar.'
	],
	[
		'Cannot reach Mistral. Check the connection and try again.',
		'Mistral est injoignable. Vérifiez la connexion et réessayez.',
		'Mistral is niet bereikbaar. Controleer de verbinding en probeer opnieuw.'
	],
	[
		'Mistral did not answer in time. Try again later.',
		'Mistral n’a pas répondu à temps. Réessayez plus tard.',
		'Mistral antwoordde niet op tijd. Probeer later opnieuw.'
	],
	[
		'Mistral stopped mid-reply. The partial answer above is all that arrived.',
		'Mistral s’est arrêté en pleine réponse. La réponse partielle ci-dessus est tout ce qui est arrivé.',
		'Mistral stopte midden in het antwoord. Het deel hierboven is alles wat aankwam.'
	],
	[
		'Mistral sent a reply this app cannot read.',
		'Mistral a envoyé une réponse illisible.',
		'Mistral stuurde een onleesbaar antwoord.'
	],
	[
		'Connect a Mistral key first.',
		'Connectez d’abord une clé Mistral.',
		'Verbind eerst een Mistral-sleutel.'
	],
	[
		'Enter your Mistral API key.',
		'Saisissez votre clé API Mistral.',
		'Vul je Mistral API-sleutel in.'
	],
	[
		'That does not look like a Mistral API key: copy it from console.mistral.ai.',
		'Cela ne ressemble pas à une clé API Mistral : copiez-la depuis console.mistral.ai.',
		'Dat lijkt geen Mistral API-sleutel: kopieer die van console.mistral.ai.'
	],
	[
		'That model is not available to this key. Pick one Mistral lists.',
		'Ce modèle n’est pas disponible avec cette clé. Choisissez-en un de la liste.',
		'Dat model is niet beschikbaar met deze sleutel. Kies er een uit de lijst.'
	],
	[
		'No AI provider enabled. Nothing was sent.',
		'Aucune IA activée. Rien n’a été envoyé.',
		'Geen AI ingeschakeld. Er is niets verstuurd.'
	],
	['The advisor stopped:', 'Le conseiller s’est arrêté :', 'De adviseur is gestopt:'],
	[
		'too many plan suggestions in one question.',
		'trop de propositions en une question.',
		'te veel voorstellen in één vraag.'
	],
	[
		'too many tool rounds in one question.',
		'trop d’étapes pour une question.',
		'te veel stappen voor één vraag.'
	],

	['Your calendar', 'Votre calendrier', 'Je kalender'],
	['The Library', 'La bibliothèque', 'De bibliotheek'],
	['A few workouts', 'Quelques séances', 'Een paar workouts'],
	['The kinds of goal', 'Les types d’objectif', 'De soorten doelen'],
	['One activity', 'Une activité', 'Eén activiteit'],
	['Its numbers, without the map', 'Ses chiffres, sans la carte', 'De cijfers, zonder de kaart'],
	['Your training', 'Votre entraînement', 'Je training'],
	[
		'The last weeks in numbers',
		'Les dernières semaines en chiffres',
		'De laatste weken in cijfers'
	],

	// Storage.
	[
		'This browser did not store the change:',
		'Ce navigateur n’a pas enregistré la modification :',
		'Deze browser heeft de wijziging niet opgeslagen:'
	],
	['Recovery snapshot not found.', 'Copie de secours introuvable.', 'Reservekopie niet gevonden.'],
	[
		'Backup export was cancelled.',
		'L’export de la sauvegarde a été annulé.',
		'Het maken van de back-up is geannuleerd.'
	],
	[
		'Backup import was cancelled.',
		'La restauration a été annulée.',
		'Het terugzetten van de back-up is geannuleerd.'
	],
	[
		'Backup file exceeds the 1 GiB size limit.',
		'La sauvegarde dépasse la limite de 1 Gio.',
		'De back-up is groter dan 1 GiB.'
	],
	[
		'Restore or delete the copy on this phone first.',
		'Restaurez ou supprimez d’abord la copie sur ce téléphone.',
		'Zet de kopie op deze telefoon eerst terug of verwijder ze.'
	],
	[
		'Type {1} to erase all local data.',
		'Tapez {1} pour effacer toutes les données locales.',
		'Typ {1} om alle lokale gegevens te wissen.'
	],
	[
		'Type {1} to restore a backup.',
		'Tapez {1} pour restaurer une sauvegarde.',
		'Typ {1} om een back-up terug te zetten.'
	],
	[
		'Type {1} to restore a snapshot.',
		'Tapez {1} pour restaurer une copie.',
		'Typ {1} om een kopie terug te zetten.'
	],
	[
		'Offline installation failed.',
		'L’installation hors ligne a échoué.',
		'De offline-installatie is mislukt.'
	],
	['Unavailable offline.', 'Non disponible hors ligne.', 'Offline niet beschikbaar.'],

	// The licence list.
	[
		'Map tiles, only after you turn them on in Settings. Every map credits them in its corner.',
		'Les fonds de carte, seulement si vous les activez dans les Réglages. Chaque carte les cite dans son coin.',
		'Kaarttegels, alleen als je ze in Instellingen aanzet. Elke kaart vermeldt ze in de hoek.'
	],
	[
		"4,063 library workouts, copied unchanged, and the coach's workout guardrails.",
		'4 063 séances de la bibliothèque, reprises telles quelles, et les garde-fous du coach pour les séances.',
		'4.063 workouts uit de bibliotheek, ongewijzigd overgenomen, en de grenzen van de coach voor workouts.'
	],
	[
		'Training-phase templates and weekly volume ranges for season plans.',
		'Les phases d’entraînement et les volumes hebdomadaires des plans de saison.',
		'Trainingsfasen en weekvolumes voor seizoensplannen.'
	],
	[
		'Filtering GPS spikes and jumps while tracking a ride.',
		'Le filtrage des sauts du GPS pendant une sortie.',
		'Het wegfilteren van gps-sprongen tijdens een rit.'
	],
	[
		'Finding climbs in a track and their grade, FIETS index and category.',
		'La recherche des ascensions dans un tracé, avec leur pente, indice FIETS et catégorie.',
		'Het vinden van klimmen in een route, met hun helling, FIETS-index en categorie.'
	],
	[
		'The shape of structured workout files.',
		'Le format des fichiers de séances.',
		'De vorm van workoutbestanden.'
	],

	// Last, so the exact sentences above win: storage that fails names what it was busy with.
	['Cannot read {1}:', 'Lecture impossible :', 'Lezen is mislukt:'],
	['Cannot load {1}:', 'Chargement impossible :', 'Laden is mislukt:'],
	['Cannot open {1}:', 'Ouverture impossible :', 'Openen is mislukt:'],
	['Cannot list {1}:', 'Lecture impossible :', 'Lezen is mislukt:'],
	['Cannot save {1}:', 'Enregistrement impossible :', 'Opslaan is mislukt:'],
	['Cannot store {1}:', 'Enregistrement impossible :', 'Opslaan is mislukt:'],
	['Cannot start:', 'Démarrage impossible :', 'Starten is mislukt:']
];
