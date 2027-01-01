// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { files } from './files';

// docs/coach-evidence.md is the coach's bibliography (AGENTS.md rule 8): every rule id and
// method constant has a row with its source and one of these labels.
const doc = readFileSync('docs/coach-evidence.md', 'utf8');
const LABELS = new Set(['published', 'rule of thumb', 'product choice', 'record']);

const section = (heading: string) => {
	const start = doc.indexOf(`\n## ${heading}\n`);
	expect(start, `docs/coach-evidence.md has a "## ${heading}" section`).toBeGreaterThan(-1);
	const end = doc.indexOf('\n## ', start + 1);
	return doc.slice(start, end === -1 ? undefined : end);
};
/** Table rows whose first cell is one backticked name, with their cells. */
const rows = (text: string) =>
	Array.from(text.matchAll(/^\| `([^`]+)` +\|(.*)\|\s*$/gm), (match) => ({
		name: match[1]!,
		cells: match[2]!.split('|').map((cell) => cell.trim())
	}));

const coaching = files.filter(
	({ file }) =>
		file.startsWith('src/lib/contexts/coaching/') &&
		!file.includes('/ui/') &&
		!file.includes('__fixtures__')
);
/** Every id the coach can write into an audit: the shapes AppliedRules are built in. */
function ruleIds(): Set<string> {
	const id = `['\`]([a-z][a-z0-9]*(?:-[a-z0-9]+)*)['\`]`;
	const shapes = [
		new RegExp(`\\b(?:rule|breach|unavailable|keepTodayEasy)\\(\\s*${id}`, 'g'),
		new RegExp(`\\breduceSessions\\([^;]*?,\\s*\\d+,\\s*${id}`, 'g'),
		new RegExp(`\\breplaceHardSession\\(\\s*[^,]+,\\s*${id}`, 'g'),
		// The shared guardrail evaluators name their rule in the result.
		new RegExp(`\\bruleId:\\s*${id},\\s*explanation`, 'g'),
		// `id: 'a'` or `id: test ? 'a' : 'b'`, before its explanation; the test's own literals are skipped.
		/\bid:\s*(?:[^,\n]*\?\s*)?(['`][a-z][a-z0-9-]*['`](?:\s*:\s*['`][a-z][a-z0-9-]*['`])?),\s*explanation\b/g
	];
	const found = new Set<string>();
	for (const { source: code } of coaching)
		for (const shape of shapes)
			for (const match of code.matchAll(shape))
				for (const literal of match[1]!.matchAll(/['`]([a-z][a-z0-9-]*)['`]|^([a-z][a-z0-9-]*)$/g))
					found.add(literal[1] ?? literal[2]!);
	return found;
}

const METHOD_FILES = [
	'src/lib/contexts/analysis/domain/ftp-estimate.ts',
	'src/lib/contexts/analysis/domain/threshold-review.ts',
	'src/lib/contexts/analysis/domain/pace-estimate.ts',
	'src/lib/contexts/analysis/domain/css-estimate.ts',
	'src/lib/contexts/analysis/domain/hr-estimate.ts',
	'src/lib/contexts/analysis/domain/heart-range.ts',
	'src/lib/contexts/analysis/domain/rpe-estimate.ts',
	'src/lib/contexts/analysis/domain/aerobic-signals.ts',
	'src/lib/contexts/analysis/domain/morning.ts',
	'src/lib/contexts/analysis/domain/compare.ts',
	'src/lib/contexts/coaching/domain/services/hrv-baseline.ts',
	'src/lib/contexts/coaching/domain/services/inferred-miss.ts',
	'src/lib/contexts/coaching/domain/services/availability-suggestion.ts',
	'src/lib/contexts/coaching/domain/services/season-input.ts',
	'src/lib/contexts/coaching/domain/services/season-progress.ts',
	'src/lib/contexts/coaching/domain/services/taper-target.ts',
	'src/lib/contexts/coaching/domain/services/session-spike.ts',
	'src/lib/contexts/coaching/domain/services/phase-policy.ts',
	'src/lib/contexts/coaching/domain/services/goal-templates.ts',
	'src/lib/contexts/coaching/domain/services/route-goal.ts'
];
const constants = () =>
	new Set(
		METHOD_FILES.flatMap((file) =>
			Array.from(
				readFileSync(file, 'utf8').matchAll(/^export const ([A-Z][A-Z0-9_]+)\b/gm),
				(match) => match[1]!
			)
		)
	);

it('finds the coach rules it checks', () => {
	const ids = ruleIds();
	for (const known of [
		'guardrail-hrv-below-baseline',
		'guardrail-yesterday-hard',
		'guardrail-today-hard',
		'goal-load-adaptation',
		'matched-session-completed',
		'session-spike-cap',
		'coverage-inferred-miss'
	])
		expect(ids).toContain(known);
	expect(ids.size).toBeGreaterThanOrEqual(70);
});

it('documents every coach rule, and only rules the code has', () => {
	const documented = rows(section('Coach rules')).map((row) => row.name);
	const ids = ruleIds();
	expect([...ids].filter((id) => !documented.includes(id)).sort()).toEqual([]);
	expect(documented.filter((id) => !ids.has(id)).sort()).toEqual([]);
	expect(documented.length).toBe(new Set(documented).size);
});

it('documents every method constant, and only constants the code has', () => {
	const documented = rows(section('Numbers')).map((row) => row.name);
	const names = constants();
	expect([...names].filter((name) => !documented.includes(name)).sort()).toEqual([]);
	expect(documented.filter((name) => !names.has(name)).sort()).toEqual([]);
});

it('labels every row and cites only listed references', () => {
	for (const { name, cells } of rows(doc))
		expect(LABELS.has(cells.at(-1)!), `${name} has a known label`).toBe(true);
	const listed = new Set(
		Array.from(section('References').matchAll(/^- \*\*\[([^\]]+)\]\*\*/gm), (m) => m[1]!)
	);
	const body = doc.slice(0, doc.indexOf('\n## References\n'));
	const cited = new Set(
		Array.from(body.matchAll(/\[([A-Z][a-z]+\d? \d{4}[a-z]?)\]/g), (m) => m[1]!)
	);
	expect([...cited].filter((key) => !listed.has(key)).sort()).toEqual([]);
	expect([...listed].filter((key) => !cited.has(key)).sort()).toEqual([]);
	for (const entry of section('References').split('\n- ').slice(1))
		expect(entry, 'each reference has a DOI, PMID, ISBN or URL').toMatch(
			/doi:10\.|PMID \d+|ISBN [\d-]+|https:\/\//
		);
});

it('keeps rule wording and documented numbers in step with the code', () => {
	const all = rows(doc);
	const row = (name: string) => {
		const found = all.find((r) => r.name === name);
		expect(found, `docs/coach-evidence.md has a row for ${name}`).toBeDefined();
		return found!;
	};
	const wording: Array<[string, string[]]> = [
		['taper-integrity', ['40-59%', 'acute:chronic']],
		['ramp-rate', ['5%', '2.5%']],
		['session-spike-cap', ['110%', '30 days']],
		['recovery-week', ['70%']],
		['guardrail-yesterday-hard', ['1.5', "week's TSS target"]],
		['guardrail-today-hard', ['1.5', "week's TSS target", 'tomorrow']],
		['goal-load-adaptation', ['read-only', 'preserve']],
		['guardrail-high-zone-time', ['25 minutes', '105%']],
		['guardrail-training-monotony', ['2.0']],
		['guardrail-soreness', ['6 or more']],
		['guardrail-hooper-load', ['18 or more']],
		['guardrail-hrv-below-baseline', ['0.5', '60-day']],
		['polarization-cap', ['z4+']],
		['goal-template-match', ['versioned', 'goal-template-unavailable']],
		['goal-growth-fast', ['5%', '10%', 'does not change']],
		['training-strain', ['no limit', 'changes nothing']],
		['goal-taper', ['last 7 days', '55%', '41-60%', 'last two days', 'Bosquet 2007']],
		['hard-spacing', ['last two days before the goal']],
		['goal-assessment', ['required', 'demonstrated', 'projected']],
		['goal-warning-only', ['never', 'revision']]
	];
	for (const [name, fragments] of wording) {
		const text = row(name).cells.join(' ');
		for (const fragment of fragments)
			expect(text, `${name} mentions "${fragment}"`).toContain(fragment);
	}
	// Simple numeric constants: the documented value must equal the exported one.
	const numeric: Array<[string, string]> = [
		['MISS_GRACE_DAYS', 'src/lib/contexts/coaching/domain/services/inferred-miss.ts'],
		['RESTING_READINGS', 'src/lib/contexts/analysis/domain/heart-range.ts'],
		['PEAK_HR_SECONDS', 'src/lib/contexts/analysis/domain/heart-range.ts'],
		['HEART_RANGE_TOLERANCE', 'src/lib/contexts/analysis/domain/heart-range.ts'],
		['HRV_SWC', 'src/lib/contexts/coaching/domain/services/hrv-baseline.ts'],
		['TWENTY_MINUTE_FACTOR', 'src/lib/contexts/analysis/domain/ftp-estimate.ts'],
		['TAPER_TARGET_DEFAULT', 'src/lib/contexts/coaching/domain/services/phase-policy.ts'],
		['TAPER_HARD_FREE_DAYS', 'src/lib/contexts/coaching/domain/services/phase-policy.ts'],
		['GOAL_HISTORY_DAYS', 'src/lib/contexts/coaching/domain/services/goal-templates.ts'],
		['GRAN_FONDO_WEEKLY_MINUTES', 'src/lib/contexts/coaching/domain/services/goal-templates.ts'],
		[
			'GRAN_FONDO_LONGEST_SESSION_MINUTES',
			'src/lib/contexts/coaching/domain/services/goal-templates.ts'
		],
		['GRAN_FONDO_INTENSITY_MINUTES', 'src/lib/contexts/coaching/domain/services/goal-templates.ts'],
		[
			'GOAL_CONFIDENCE_MIN_ACTIVE_WEEKS',
			'src/lib/contexts/coaching/domain/services/goal-templates.ts'
		]
	];
	for (const [name, file] of numeric) {
		const match = readFileSync(file, 'utf8').match(new RegExp(`export const ${name} = ([\\d.]+)`));
		expect(match, `${name} is exported from ${file}`).not.toBeNull();
		expect(row(name).cells[0], `${name} documented value`).toBe(match![1]!);
	}
	expect(row('SESSION_SPIKE_LIMITS').cells[0]).toContain('1.1');
	expect(row('TAPER_REDUCTION_BAND').cells[0]).toBe('0.41-0.60');
});
