// SPDX-License-Identifier: Apache-2.0
// Reference for the library page's choosing and searching rules (see README.md, steps 2.2 and 2.3).
// It prints the answers the app must give for the real library. Not app code: do not import it.
// Usage, once step 1.2 has added the new fields:
//   node proposals/library-time-and-legs/reference.mjs static/workouts/index.json.gz
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const bytes = readFileSync(process.argv[2]);
const index = JSON.parse(bytes[0] === 0x1f ? gunzipSync(bytes) : bytes);
const library = index
	.map((row, order) => ({
		id: row.id,
		sport: row.sport,
		name: row.name,
		minutes: Math.round(row.durationMin),
		load: row.tssAtFtp === null ? null : Math.round(row.tssAtFtp),
		emphasis: row.emphasis,
		shape: row.shape,
		effortSeconds: row.effortSeconds,
		efforts: row.efforts,
		outline: row.outline,
		order,
		own: false,
		copyOf: row.copyOf ?? null
	}))
	.filter((item) => item.copyOf === null);
/** The three built-in workouts, as rows without a calibration. */
const own = [
	{ id: 'cadence', sport: 'ride', name: 'Cadence ladder', minutes: 30 },
	{ id: 'endurance', sport: 'ride', name: 'Steady endurance', minutes: 60 },
	{ id: 'tempo', sport: 'run', name: 'Tempo repeats', minutes: 35 }
].map((item, order) => ({ ...item, load: null, emphasis: null, shape: null, order, own: true }));

/* ---- step 2.2: ranking and choosing ---- */

/** Sets that leave most of the time empty, or run to many repeats, are rarely what you want. */
function thin(item) {
	const share = (item.effortSeconds * item.efforts) / (item.minutes * 60);
	if (item.shape === 'burst') return Math.max(0, 0.16 - share) * 300;
	if (!['long', 'mid', 'short'].includes(item.shape)) return 0;
	return Math.max(0, 0.42 - share) * 160 + Math.max(0, item.efforts - 6) * 6;
}
/** Lower is plainer: fewer different steps first. */
const plainness = (item) =>
	item.outline.length +
	(item.shape === 'mixed' ? 40 : 0) +
	(item.efforts === 1 && item.shape !== 'steady' ? 26 : 0) +
	(item.effortSeconds % 60 && item.effortSeconds > 60 ? 24 : 0) +
	(item.minutes % 5 ? 4 : 0) +
	thin(item);
function rank(list, near) {
	const score = (item) => plainness(item) + (near ? Math.abs(item.minutes - near) * 6 : 0);
	return [...list].sort((a, b) => score(a) - score(b) || a.order - b.order);
}
const TURNS = [
	'sweetspot',
	'endurance',
	'threshold',
	'tempo',
	'vo2',
	'recovery',
	'anaerobic',
	'test'
];
/** One of each emphasis in turn, so a mixed list looks mixed. */
function takeTurns(list) {
	const lanes = TURNS.map((emphasis) => list.filter((item) => item.emphasis === emphasis));
	const longest = Math.max(...lanes.map((lane) => lane.length));
	return Array.from({ length: longest }, (_, i) =>
		lanes.map((lane) => lane[i]).filter(Boolean)
	).flat();
}
function firstOfEach(list, key, limit = Infinity) {
	const seen = new Set();
	const kept = [];
	for (const item of list) {
		if (kept.length >= limit) break;
		if (seen.has(key(item))) continue;
		seen.add(key(item));
		kept.push(item);
	}
	return kept;
}
const FEELS = {
	easy: ['recovery', 'endurance'],
	medium: ['tempo', 'sweetspot'],
	hard: ['threshold', 'vo2'],
	'all-out': ['anaerobic']
};
function pickWorkouts(items, feel, minutes) {
	const pool = items.filter((item) => FEELS[feel].includes(item.emphasis));
	const longest = minutes >= 180 ? 999 : minutes;
	let picks = [];
	for (const room of [5, 10, 20, 45, 999]) {
		const close = pool.filter(
			(item) => item.minutes >= minutes - room && item.minutes <= longest + room
		);
		const turns = takeTurns(rank(close, minutes));
		picks = firstOfEach(turns, (item) => `${item.name}/${item.emphasis}`, 13);
		if (picks.length > 2) break;
	}
	return picks;
}

/* ---- step 2.3: searching ---- */

const length = (minutes) =>
	minutes < 60
		? `${minutes} min`
		: minutes % 60
			? `${Math.floor(minutes / 60)} h ${minutes % 60}`
			: `${minutes / 60} h`;
const clock = (s) =>
	s < 60
		? `${s} s`
		: s % 60
			? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
			: `${s / 60} min`;
const total = (h, m) => Math.round(parseFloat(h.replace(',', '.')) * 60) + Number(m ?? 0);
const near = (minutes) => ({
	label: length(minutes),
	near: minutes,
	test: (item) => Math.abs(item.minutes - minutes) <= Math.max(5, minutes * 0.08)
});
const under = (minutes) => ({
	label: `Under ${length(minutes)}`,
	test: (item) => item.minutes <= minutes
});
const over = (minutes) => ({
	label: `Over ${length(minutes)}`,
	near: minutes,
	test: (item) => item.minutes >= minutes
});
const effort =
	(label, ...emphases) =>
	() => ({ label, test: (item) => emphases.includes(item.emphasis) });
const HOURS =
	'(\\d+(?:[.,]\\d+)?)\\s*(?:hours?|hrs?|h)\\s*(\\d{1,2})?(?:\\s*(?:minutes|mins?|m))?\\b';
const LESS = '(?:<|\\bunder|(?<!vo2 ?)\\bmax|\\bat most|\\bless than|\\bup to)\\s*';
const MORE = '(?:>|\\bover(?!-| ?under)|\\bat least|\\bmore than)\\s*';
const TEST = '(?:(?:ftp|fitness)\\s+)?tests?\\b';
/** What the words mean. Order matters: each rule takes its words away from the ones below it. */
const RULES = [
	[
		new RegExp(`\\b(\\d+)\\s*(?:minutes|mins?|m)\\s+${TEST}`),
		([, m]) => ({
			label: `${m} min test`,
			test: (item) => item.emphasis === 'test' && item.name.startsWith(`${m} min`)
		})
	],
	[new RegExp(`\\b${TEST}`), effort('Fitness test', 'test')],
	[
		/\b(\d+)\s*[x×*]\s*(\d+)(?![\d/])(?:\s*(sec|s|min|m|'|")(?![a-z\d]))?/,
		([, n, d, unit]) => {
			// Without a unit, 3x12 means minutes and 6x40 means seconds.
			const seconds = /^(s|sec|")$/.test(unit ?? '') || (!unit && d >= 40) ? Number(d) : d * 60;
			return {
				label: `${n} × ${clock(seconds)}`,
				test: (item) => item.efforts === Number(n) && item.effortSeconds === seconds
			};
		}
	],
	[
		/\b(\d+)\s*\/\s*(\d+)\b/,
		([, on, off]) => ({
			label: `${on}/${off} s`,
			test: (item) =>
				item.name.includes(`${on}/${off} s`) ||
				(item.shape === 'burst' &&
					item.effortSeconds === Number(on) &&
					item.outline.includes(` ${off}@`))
		})
	],
	[new RegExp(LESS + HOURS), ([, h, m]) => under(total(h, m))],
	[new RegExp(`${LESS}(\\d+)\\s*(?:minutes|mins?|m)?\\b`), ([, m]) => under(Number(m))],
	[new RegExp(MORE + HOURS), ([, h, m]) => over(total(h, m))],
	[new RegExp(`${MORE}(\\d+)\\s*(?:minutes|mins?|m)?\\b`), ([, m]) => over(Number(m))],
	[/\b(\d):(\d\d)\b/, ([, h, m]) => near(total(h, m))],
	[/\b(?:an? )?half (?:an? )?hour\b/, () => near(30)],
	[/\ban hour\b/, () => near(60)],
	[new RegExp(`\\b${HOURS}`), ([, h, m]) => near(total(h, m))],
	[/\b(\d+)\s*(?:minutes|mins?|m)\b/, ([, m]) => near(Number(m))],
	[
		/\b(?:load|tss)\s*(\d+)\b|\b(\d+)\s*(?:load|tss)\b/,
		([, a, b]) => ({
			label: `Load ${a ?? b}`,
			test: (item) => item.load !== null && Math.abs(item.load - (a ?? b)) <= 5
		})
	],
	[/\bover[- ]?unders?\b/, () => ({ label: 'Over-unders', test: (item) => item.shape === 'wave' })],
	[/\bsweet ?spot\b|\bss\b/, effort('Sweet spot', 'sweetspot')],
	[/\bvery easy\b|\brecovery\b|\bspin\b|\bzone ?1\b|\bz1\b/, effort('Recovery', 'recovery')],
	[/\beasy\b/, effort('Easy', ...FEELS.easy)],
	[/\bendurance\b|\bzone ?2\b|\bz2\b/, effort('Endurance', 'endurance')],
	[/\btempo\b|\bzone ?3\b|\bz3\b/, effort('Tempo', 'tempo')],
	[/\bmedium\b/, effort('Medium', ...FEELS.medium)],
	[/\bthreshold\b|\bftp\b|\bzone ?4\b|\bz4\b/, effort('Threshold', 'threshold')],
	[/\bvo2 ?(?:max)?\b|\bzone ?5\b|\bz5\b/, effort('VO2 max', 'vo2')],
	[
		/\banaerobic\b|\bsprints?\b|\ball[- ]out\b|\bzone ?6\b|\bz6\b/,
		effort('Anaerobic', 'anaerobic')
	],
	[/\bhard\b/, effort('Hard', ...FEELS.hard)],
	[/\bsteady\b/, () => ({ label: 'Steady', test: (item) => item.name.startsWith('Steady') })],
	[
		/\bladders?\b|\bpyramids?\b/,
		() => ({ label: 'Ladder', test: (item) => item.shape === 'ladder' })
	],
	[/\bbursts?\b|\bshort\b/, () => ({ label: 'Bursts', test: (item) => item.shape === 'burst' })],
	[
		/\bblocks?\b|\bintervals?\b|\brepeats?\b/,
		() => ({ label: 'Intervals', test: (item) => item.efforts > 1 })
	],
	[/\b(\d{2,3})\b/, ([, m]) => near(Number(m))],
	[/\b(?:rides?|runs?|a|an|the|of|for|with|min|minutes?|workouts?|please|and|to)\b/, () => null]
];

/** Read the text into terms, in the order they were typed; `from` and `text` locate each one. */
function parse(items, typed) {
	const named = (item, word) => item.name.toLowerCase().includes(word);
	let left = typed.toLowerCase();
	const terms = [];
	for (const [pattern, make] of RULES)
		for (let hit = pattern.exec(left); hit; hit = pattern.exec(left)) {
			const [text] = hit;
			const term = make(hit);
			if (term) terms.push({ ...term, text, from: hit.index });
			left =
				left.slice(0, hit.index) + ' '.repeat(text.length) + left.slice(hit.index + text.length);
		}
	// A word no rule explains still searches the names.
	const unknown = [];
	for (const { 0: word, index: from } of left.matchAll(/[\p{L}\d]{2,}/gu))
		if (items.some((item) => named(item, word)))
			terms.push({ label: word, text: word, from, test: (item) => named(item, word) });
		else unknown.push(word);
	return { terms: terms.sort((a, b) => a.from - b.from), unknown };
}
function search(items, typed) {
	const { terms, unknown } = parse(items, typed);
	// Your own workouts have no calibration, so a term also matches the words in their names.
	const matches = (item, term) =>
		term.test(item) || (item.own && item.name.toLowerCase().includes(term.text));
	const found = terms.length ? items.filter((i) => terms.every((term) => matches(i, term))) : [];
	const ranked = rank(
		found.filter((item) => !item.own),
		terms.find((term) => term.near)?.near
	);
	const hits = [
		...found.filter((item) => item.own),
		...firstOfEach(ranked, (item) => `${item.name}/${item.emphasis}/${item.minutes}`)
	];
	return { terms, unknown, hits };
}

/* ---- the answers ---- */

const show = (item) =>
	item ? `${item.name}, ${item.emphasis ?? 'own'}, ${item.minutes} min (${item.id})` : 'nothing';
const of = (sport) => [...own, ...library].filter((item) => item.sport === sport);
console.log(`${library.length} workouts, ${index.length - library.length} copies\n\nPicks`);
for (const [sport, feel, minutes] of [
	['ride', 'easy', 30],
	['ride', 'easy', 90],
	['ride', 'medium', 45],
	['ride', 'medium', 60],
	['ride', 'medium', 180],
	['ride', 'hard', 45],
	['ride', 'hard', 60],
	['ride', 'all-out', 20],
	['ride', 'all-out', 60],
	['run', 'easy', 45],
	['run', 'medium', 45],
	['run', 'hard', 45],
	['run', 'all-out', 45]
]) {
	const picks = pickWorkouts(of(sport), feel, minutes);
	console.log(`${sport}, ${feel}, ${minutes} min: ${picks.length}`);
	for (const item of picks.slice(0, 3)) console.log(`  ${show(item)}`);
}
console.log('\nSearches');
for (const [sport, queries] of [
	[
		'ride',
		[
			'3x12',
			'3×12 min',
			'3x12 sweet spot',
			'5 x 4min vo2max',
			"4x4'",
			'6x40',
			'30/30',
			'20/40',
			'1 hour easy',
			'1h30',
			'1,5 h',
			'2:00',
			'half an hour',
			'45 min vo2',
			'vo2 max 45 min',
			'max 45 min vo2 max',
			'medium 45',
			'sweet spot 90',
			'over-unders under 1h',
			'over unders 1h',
			'over 2h endurance',
			'easy under 40 min',
			'at least 2 hours easy',
			'tss 60',
			'vo2 45 min 60 load',
			'ftp test',
			'20 min test',
			'ramp test',
			'hard',
			'intervals',
			'cadence ladder',
			'steady endurance',
			'3x12 vo2 20 min',
			'banana',
			'3x12 banana'
		]
	],
	['run', ['easy', 'long run', 'intervals', 'under 40 min', 'tempo repeats', 'vo2max']]
])
	for (const query of queries) {
		const { terms, unknown, hits } = search(of(sport), query);
		const read = [...terms.map((term) => `[${term.label}]`), ...unknown.map((word) => `~${word}~`)];
		console.log(`${sport} "${query}" ${read.join(' ')} ${hits.length}: ${show(hits[0])}`);
	}
