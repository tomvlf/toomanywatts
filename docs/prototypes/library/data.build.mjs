// SPDX-License-Identifier: Apache-2.0
// Reads the app's generated workout library and writes data.js for the library prototypes: exact
// copies dropped, and each workout named by its own steps ("3 × 12 min"), because 1,713 of the
// 4,082 library titles repeat another title.
// Usage: node data.build.mjs <folder with index.json.gz> [--report]
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const [folder, report] = process.argv.slice(2);
const read = (name) => JSON.parse(gunzipSync(readFileSync(`${folder}/${name}.json.gz`)));
const index = read('index');
const files = {};
for (const category of new Set(index.map((item) => item.category)))
	Object.assign(files, read(category));

const round = (value) => Math.round(value * 10) / 10;
/** Every step in riding order as [seconds, from %, to %, phase]; neighbours alike are joined. */
function flatten(workout) {
	const out = [];
	const walk = (node, phase) => {
		if (node.type === 'section') return node.content.forEach((n) => walk(n, node.phase));
		if (node.type === 'repeat') {
			for (let i = 0; i < node.count; i++) node.content.forEach((n) => walk(n, phase));
			return;
		}
		const { intensity } = node;
		const [from, to] =
			intensity.type === 'ramp'
				? [intensity.start.percent, intensity.end.percent]
				: [intensity.value.percent, intensity.value.percent];
		const last = out.at(-1);
		if (last && last[1] === last[2] && from === to && last[2] === from && last[3] === phase)
			last[0] += node.volume.value;
		else out.push([node.volume.value, round(from), round(to), phase]);
	};
	workout.content.forEach((node) => walk(node, null));
	return out;
}
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
/** Repeats folded together: a step, or [count, [steps]], once inside another at most. */
function fold(list, eq = same) {
	const out = [];
	for (let i = 0; i < list.length;) {
		let best = null;
		for (let size = 1; size <= 10 && i + size * 2 <= list.length; size++) {
			let count = 1;
			while (
				i + size * (count + 1) <= list.length &&
				list.slice(i, i + size).every((item, k) => eq(item, list[i + size * count + k]))
			)
				count++;
			const saved = size * (count - 1);
			if (count > 1 && size > 1 && (!best || saved > best.saved)) best = { size, count, saved };
		}
		if (best) {
			out.push([best.count, list.slice(i, i + best.size)]);
			i += best.size * best.count;
		} else out.push(list[i++]);
	}
	return out;
}
const isSet = (item) => Array.isArray(item[1]);
const eqDeep = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const say = (long) => {
	// 48:05 reads as 48 min; short efforts keep their seconds.
	const s = long >= 600 ? Math.round(long / 60) * 60 : long;
	return s < 60
		? `${s} s`
		: s % 60
			? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
			: `${s / 60} min`;
};
const pct = (seg) => (seg[1] + seg[2]) / 2;

/**
 * What the rider does in the main part, read from the steps alone.
 * Returns [name, shape, seconds of one effort, how many efforts].
 */
function describe(all, item) {
	const main = all.filter((s) => s[3] !== 'warmup' && s[3] !== 'cooldown');
	const steps = main.length ? main : all;
	const total = all.reduce((sum, s) => sum + s[0], 0);
	// An effort is a stretch at the workout's own hard zone, bounded by easier riding.
	const FLOORS = { anaerobic: 119, vo2: 104, threshold: 91, sweetspot: 84 };
	const base = item.sport === 'run' ? 82 : 76;
	const find = (floor) => {
		const efforts = [];
		let open = null;
		for (const step of steps) {
			if (pct(step) >= floor) {
				open ??= { s: 0, parts: [], rest: 0 };
				open.s += step[0];
				open.parts.push(step);
			} else {
				if (open) efforts.push(open);
				if (open) open.rest = step[0];
				open = null;
			}
		}
		if (open) efforts.push(open);
		return efforts;
	};
	const sum = (list) => list.reduce((all, e) => all + e.s, 0);
	let efforts = find(base);
	const wavy = (e) => {
		if (e.parts.length < 4) return false;
		let turns = 0;
		for (let i = 2; i < e.parts.length; i++)
			if ((pct(e.parts[i]) - pct(e.parts[i - 1])) * (pct(e.parts[i - 1]) - pct(e.parts[i - 2])) < 0)
				turns++;
		return turns >= 2;
	};
	let hard = sum(efforts);
	if (item.emphasis === 'test') {
		const rising = steps.length > 7 && steps.every((s, i) => !i || pct(s) >= pct(steps[i - 1]) - 1);
		const longest = efforts.sort((a, b) => b.s - a.s)[0];
		return [rising ? 'Ramp test' : longest ? `${say(longest.s)} test` : 'Test', 'test', 0, 0];
	}
	const easy = item.emphasis === 'recovery' || item.emphasis === 'endurance';
	if (!efforts.length || hard < 90 || (easy && hard < total * 0.3)) {
		const equal = efforts.length && efforts.every((e) => e.s === efforts[0].s);
		const extra = !equal
			? `${efforts.length} efforts`
			: `${efforts.length > 1 ? `${efforts.length} × ` : ''}${say(efforts[0].s)}`;
		if (hard > 0) return [`Steady + ${extra}`, 'steady', total, 1];
		const flat = steps.filter((s) => s[1] === s[2]).map(pct);
		const spread = flat.length ? Math.max(...flat) - Math.min(...flat) : 0;
		return [spread < 12 ? 'Steady' : 'Rolling', 'steady', total, 1];
	}
	const waves = efforts.filter(wavy);
	if (sum(waves) > hard * 0.5) {
		const s = waves[0].s;
		const equal = waves.every((e) => Math.abs(e.s - s) < 45);
		return [
			waves.length === 1
				? `Over-unders ${say(s)}`
				: equal
					? `Over-unders ${waves.length} × ${say(s)}`
					: `Over-unders × ${waves.length}`,
			'wave',
			s,
			waves.length
		];
	}
	const focused = find(FLOORS[item.emphasis] ?? base);
	if (sum(focused) >= 40 && item.sport !== 'run') {
		efforts = focused;
		hard = sum(efforts);
	}
	// The effort length that holds most of the hard time names the workout.
	const by = new Map();
	for (const e of efforts) by.set(e.s, [...(by.get(e.s) ?? []), e]);
	const sets = [...by].map(([s, list]) => ({ s, n: list.length, time: s * list.length, list }));
	sets.sort((a, b) => b.time - a.time);
	const top = sets[0];
	const lengths = sets.map((set) => set.s);
	const shape = (s) => (s >= 480 ? 'long' : s >= 170 ? 'mid' : s > 60 ? 'short' : 'burst');
	if (top.time < hard * 0.55 && sets.length > 2) {
		const order = efforts.map((e) => e.s);
		const down = order.every((s, i) => !i || s <= order[i - 1]);
		const up = order.every((s, i) => !i || s >= order[i - 1]);
		const peak = order.indexOf(Math.max(...order));
		const pyramid =
			peak > 0 &&
			peak < order.length - 1 &&
			order.every((s, i) => !i || (i <= peak ? s >= order[i - 1] : s <= order[i - 1]));
		if (order.length > 2 && order.length < 9 && (down || up || pyramid)) {
			const text = order.every((s) => s % 60 === 0)
				? `${order.map((s) => s / 60).join('-')} min`
				: `${order.length} efforts`;
			return [
				`${pyramid ? 'Pyramid' : 'Ladder'} ${text}`,
				'ladder',
				Math.max(...order),
				order.length
			];
		}
		return [`Mixed, ${efforts.length} efforts`, 'mixed', Math.max(...lengths), efforts.length];
	}
	const rests = top.list.slice(0, -1).map((e) => e.rest);
	const rest = rests.sort((a, b) => a - b)[Math.floor(rests.length / 2)] ?? 0;
	if (top.s <= 60 && top.n >= 4 && rest) {
		// Sets of bursts: a longer rest splits them.
		let groups = 1;
		for (const r of top.list.slice(0, -1).map((e) => e.rest)) if (r > rest * 2.5) groups++;
		const each = top.n / groups;
		const count = groups > 1 && Number.isInteger(each) ? `${groups} × ${each}` : `${top.n}`;
		const unit =
			rest <= 120 && (top.s < 60 || rest < 60)
				? rest < 60 || (top.s < 60 && rest === 60)
					? `${top.s}/${rest} s`
					: `${top.s} s`
				: say(top.s);
		return [`${count} × ${unit}`, 'burst', top.s, top.n];
	}
	return [`${top.n} × ${say(top.s)}`, shape(top.s), top.s, top.n];
}

const FOCUS = [
	'recovery',
	'endurance',
	'tempo',
	'sweetspot',
	'threshold',
	'vo2',
	'anaerobic',
	'test'
];
const SHAPES = ['steady', 'long', 'mid', 'short', 'burst', 'wave', 'ladder', 'mixed', 'test'];
const seen = new Map();
const rows = [];
for (const item of index) {
	const all = flatten(files[item.id]);
	const key = item.sport + JSON.stringify(all.map((s) => s.slice(0, 3)));
	if (seen.has(key)) continue;
	seen.set(key, item.id);
	const [name, shape, effort, count] = describe(all, item);
	const bare = all.map((s) => s.slice(0, 3));
	const folded = fold(fold(bare), eqDeep);
	const code = (list) =>
		list
			.map((x) =>
				isSet(x) ? `${x[0]}(${code(x[1])})` : `${x[0]}@${x[1]}${x[2] === x[1] ? '' : `~${x[2]}`}`
			)
			.join(' ');
	rows.push([
		rows.length,
		item.sport === 'run' ? 1 : 0,
		item.sport === 'run' ? files[item.id].title.replace(/ (\d+) min$/, '') : name,
		FOCUS.indexOf(item.emphasis),
		SHAPES.indexOf(shape),
		Math.round(all.reduce((sum, s) => sum + s[0], 0) / 60),
		Math.round(item.tssAtFtp),
		Math.round(item.if * 100),
		effort,
		count,
		code(folded),
		item.title.replace(/ \(\d+min\)$/, '')
	]);
}
const text = `// SPDX-License-Identifier: Apache-2.0
// Generated by data.build.mjs from the app's workout library (Domestique, Apache-2.0).
// id, run, name, focus, shape, minutes, load, intensity, effort seconds, efforts, steps
globalThis.LIBRARY = [
${rows.map((row) => JSON.stringify(row.slice(0, 11))).join(',\n')}
];
`;
if (report) {
	const count = (list) =>
		Object.entries(list.reduce((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {})).sort(
			(a, b) => b[1] - a[1]
		);
	console.log(rows.length, 'workouts', (text.length / 1024) | 0, 'KB');
	console.log(count(rows.map((r) => SHAPES[r[4]])).join(' | '));
	console.log(
		FOCUS.map(
			(f, i) => `${f}: ${count(rows.filter((r) => r[3] === i).map((r) => SHAPES[r[4]])).join(' ')}`
		).join('\n')
	);
	console.log(
		count(rows.map((r) => r[2]))
			.slice(0, 60)
			.join(' | ')
	);
	const names = new Set(rows.map((r) => [r[2], r[3], r[5]].join()));
	console.log('distinct name+focus+minutes', names.size);
	for (let i = 7; i < rows.length; i += 90)
		console.log(
			rows[i][2],
			'|',
			FOCUS[rows[i][3]],
			rows[i][5],
			'|',
			rows[i][11],
			'|',
			rows[i][10].slice(0, 110)
		);
} else writeFileSync(new URL('data.js', import.meta.url), text);
