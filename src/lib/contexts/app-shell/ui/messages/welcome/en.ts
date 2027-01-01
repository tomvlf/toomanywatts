// SPDX-License-Identifier: Apache-2.0
/**
 * @file The welcome page's words in English. This file is the contract: `Messages` is its type,
 * and fr.ts and nl.ts must match it exactly. scripts/welcome-i18n.mjs renders the static pages
 * from these modules; keys ending in _html carry reviewed inline markup and are injected raw,
 * every other value is HTML-escaped. No runtime imports: Node imports this file directly.
 */

export const en = {
	meta_title: 'Too Many Watts: know what to ride today',
	meta_description:
		'A free training app for cycling, running, swimming and rowing. It plans your season, runs your smart trainer and shows how fit you are. No account, and your data stays on your device.',
	meta_og_title: 'Know what to ride today',
	meta_og_description:
		'Too Many Watts plans your season, runs your smart trainer and shows how fit you are. Free, without an account.',

	chrome_skip: 'Skip to content',
	chrome_nav_aria: 'On this page',
	chrome_nav_what: 'What it does',
	chrome_nav_compare: 'Compare',
	chrome_nav_start: 'Get started',
	chrome_open_app: 'Open the app',
	chrome_lang_aria: 'Language',

	hero_h1: 'Know what to ride today',
	hero_p:
		'Too Many Watts plans your season, guides your workouts and shows how fit you are. Free, no account, and your data stays on your device.',
	hero_alt_ride: 'A ride in the app: 177 of 177 watts, interval 2 of 6, 35 seconds left.',
	hero_alt_home:
		"The app's home page: today a hard ride of 1 hour 15 drawn as a rider among hills, the week, form and the goal.",

	what_h2: 'A road to your goal',
	what_p:
		'Pick a gran fondo, 100 km, a stage race, a half marathon, a marathon, a 1,500 m swim, a 3/5 km open-water swim or a rowing race from 2,000 m to a half marathon, and the days you can train. You get every week up to that day, and the road changes when your training does.',
	what_note: 'No goal yet? Choose “Get fitter”.',
	what_alt:
		"The coach page: a season drawn as a road uphill to a gran fondo in 73 days, with today's hard ride.",

	cal_h2: 'See the whole month',
	cal_p:
		'Every day is a bar: taller is longer, the color is the effort, solid is done and pale is still to come. A tap on a day opens its rides.',
	cal_alt:
		"The calendar page: February as a grid of days, each a bar whose height is the ride's length and whose color is its effort, and the chosen day's ride with its workout shape.",

	ride_h2: 'It runs your trainer',
	ride_p:
		'Choose from over 3,400 workouts and your smart trainer follows each interval. Or ride a GPX route or one of your own climbs, and feel the slope.',
	ride_note: 'Heart rate straps, power meters and cadence sensors work too.',
	ride_alt:
		'The ride screen: the workout wound round a dial, the target and your power in the middle, and the time left in large figures.',

	lib_h2: 'Find your next workout',
	lib_p:
		"Filter the library by time and effort. Every workout is drawn as its shape: the warm-up, the intervals and the cool-down, each step in its zone's color. Swimming workouts use metres and rest, with a large-step pool page that works offline. Rowing workouts are in minutes and watts.",
	lib_alt:
		'The library page: one-hour tempo workouts such as 20 × 1 min and 3 × 12 min, each drawn as its intervals, with a Start button beside.',

	fit_h2: 'Know how fit you are',
	fit_p:
		'Your fitness, your freshness and your power, in one picture and in plain words. Every activity counts, also the ones you did before you came here.',
	fit_alt: 'The athlete page: training well, tired and getting fitter, with an FTP of 255 watts.',

	time_h2: 'The Time machine',
	time_p:
		'Are you better than you were? Put today next to any day in your past: a year ago, last month or the best day you ever had. It shows you the difference in four ways.',
	time_alt_numbers:
		'Stronger now: seven of seven numbers are better than a year ago, such as FTP 255 against 232.',
	time_h3_numbers: 'Numbers',
	time_p_numbers: 'Fitness, hours, FTP and best efforts, side by side.',
	time_alt_climbs: "Mont Ventoux, 12:49 faster: two riders on the road to the top, today's ahead.",
	time_h3_climbs: 'Climbs',
	time_p_climbs: 'You race yourself up Mont Ventoux. For runners: a race.',
	time_alt_power: 'Power for 20 minutes: 262 watts today, 241 a year ago.',
	time_h3_power: 'Power',
	time_p_power: 'Slide to any time and see the watts you gained. For runners: pace.',
	time_alt_bottles: "Fitter now: today's bottle is much taller than the one of a year ago.",
	time_h3_bottles: 'Bottles',
	time_p_bottles: 'A taller bottle is fitter, a fuller one is fresher.',
	time_credit:
		'Climb times are estimates from your own numbers. So is power for a time without a best effort.',

	climbs_h2: 'It finds your climbs',
	climbs_p:
		"You don't have to mark anything. The app searches every ride with GPS and height for climbs, also the rides you import, and times you on each one.",
	climbs_dt_found: 'Found',
	climbs_dd_found: 'Any hill of 30 m up or more, at least 300 m long and 3% steep.',
	climbs_dt_named: 'Named',
	climbs_dd_named:
		"It knows 2,407 named climbs in nine countries, from the Oude Kwaremont to Mont Ventoux. A hill it doesn't know gets its name from you.",
	climbs_dt_compared: 'Compared',
	climbs_dd_compared: 'Ride it again and you see all your times, with your best one marked.',
	climbs_credit_html:
		'Climb data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> (ODbL); <a href="https://github.com/cycletrip/european-climbs-dataset">CycleTrip</a>, CC BY 4.0. Heights: Copernicus EU-DEM.',
	climbs_alt_list:
		'The climbs page: 15 of 145 climbs in the Flemish Ardennes ridden, on a map and in a list with best times.',
	climbs_alt_detail:
		'Oude Kwaremont, 1.6 km at 4.1%: a best time of 4:55, and every earlier time with its date.',

	act_h2: 'Every activity, in detail',
	act_p:
		'The route on the map or the pool lengths and the key numbers at a glance, with every climb, kilometre and best effort below. Tap any part to see it on the map and in the charts.',
	act_alt:
		'The activity page: a ride through the Flemish Ardennes drawn on the map, with distance, time, speed, climbing and power at a glance and the elevation chart below.',

	heat_h2: 'Watch your map grow',
	heat_p:
		'Every ride and run lights up its roads on the heatmap, brighter the more often you go there. Press play and the months go by, with each month’s new roads in their own color.',
	heat_note: 'Tap a road to see every time you were on it.',
	heat_alt:
		'The heatmap in December 2026: 286 km of roads, 26 km of them new, with a bar for every month.',

	why_h2: 'Why ride with it',
	why_dt_free: 'Free',
	why_dd_free_html:
		'No subscription, no ads. The code is <a href="https://github.com/tomvlf/toomanywatts">open source</a>.',
	why_dt_yours: 'Yours',
	why_dd_yours: "Your activities are stored on your device. We can't see them.",
	why_dt_offline: 'Offline',
	why_dd_offline: 'After the first visit it works without internet, down in the basement too.',
	why_dt_explained: 'Explained',
	why_dd_explained_html:
		'<a href="https://github.com/tomvlf/toomanywatts/blob/main/docs/coach-evidence.md">Every coaching rule</a> is written down: from a study, a rule of thumb, or our own choice.',

	cmp_h2: 'Next to the others',
	cmp_th_app: 'App',
	cmp_th_price: 'Price',
	cmp_th_for: 'Choose it for',
	cmp_th_tmw: 'What Too Many Watts does instead',
	cmp_label_price: 'Price',
	cmp_label_for: 'Choose it for',
	cmp_label_tmw: 'Too Many Watts',
	cmp_zwift_price: 'About $19.99 a month',
	cmp_zwift_for: 'Virtual worlds, races and group rides',
	cmp_zwift_tmw: 'No game: your target, your power and the time left',
	cmp_tr_price: '$21.99 a month or $209.99 a year',
	cmp_tr_for: 'Adaptive cycling plans in its own apps',
	cmp_tr_tmw: 'Plans for free, and for runners, swimmers and rowers too',
	cmp_strava_price: 'Free, or €10.99 a month or €69.99 a year',
	cmp_strava_for: 'Friends, clubs and segments',
	cmp_strava_tmw: 'Fitness, a heatmap and a training plan without a subscription',
	cmp_tp_price: 'Free, or $19.95 a month or $134.99 a year',
	cmp_tp_for: 'Training with a human coach',
	cmp_tp_tmw: 'Your plan is included, not sold apart',
	cmp_iv_price: 'Free, or $4 a month as a supporter',
	cmp_iv_for: 'Deep analysis on all your devices',
	cmp_iv_tmw: 'Runs your trainer. Connect the two and use both',
	cmp_credit:
		"Prices from each app's own website on 26 December 2026; Zwift's from US press. They can differ in your country. All names belong to their owners.",
	cmp_lacks_h3: "What you won't find here",
	cmp_lacks_1: 'Virtual worlds, races or friends to follow',
	cmp_lacks_2: 'A direct link with Garmin',
	cmp_lacks_3: 'Many running workouts: there are 19',
	cmp_lacks_4: 'Trainers and sensors on an iPhone or iPad',

	start_h2: 'Get started',
	start_1_h3: 'Open it',
	start_1_p: 'In Chrome, Edge, Opera, Brave or Samsung Internet, on a computer or Android phone.',
	start_1_p2_html:
		'There is also a <a href="https://github.com/tomvlf/toomanywatts/releases">test version of an Android app</a>. Sensors, and recording with the screen off, do not work in it yet.',
	start_2_h3: 'Bring your activities',
	start_2_p:
		'A Strava export, FIT or GPX files, or connect Intervals.icu. Type a swim, or start from zero.',
	start_3_h3: 'Pick a goal',
	start_3_p: 'And the days you can train. Your plan is ready at once.',
	start_4_h3: 'Press Start',
	start_4_p: 'Connect your trainer and ride. No trainer? Your phone records rides outside too.',

	ask_h2: 'Good to know',
	ask_1_summary: 'Which trainers work?',
	ask_1_p:
		'Smart trainers and treadmills that speak Bluetooth FTMS. Many newer Tacx trainers do, some after a firmware update. ANT+ does not work.',
	ask_2_summary: 'Does it work on an iPhone?',
	ask_2_p:
		'Not with a trainer or sensors: Safari cannot reach Bluetooth devices. Use a computer or an Android phone for that.',
	ask_3_summary: 'Where is my data?',
	ask_3_p_html:
		'In your browser, on your device. If you clear the browser\'s data, your rides are gone, so make a backup now and then: one file, in Settings. A new device starts empty until you restore that file. More in the <a href="/privacy">privacy notice</a>.',
	ask_4_summary: 'Is there AI in it?',
	ask_4_p:
		'The coach is not AI: it follows fixed rules. There is a chat you can turn on with your own Mistral key. Your question and the training data it needs then go to Mistral, and it says what it used.',
	ask_5_summary: 'Is it medical advice?',
	ask_5_p: 'No. If you are ill, injured or unsure, ask a doctor before you train.',

	foot_note: 'The screens show sample data.',
	foot_aria: 'More',
	foot_privacy: 'Privacy',
	foot_source: 'Source code',
	foot_report: 'Report a problem'
};

/** The shape every locale's welcome catalog must have. */
export type Messages = typeof en;
