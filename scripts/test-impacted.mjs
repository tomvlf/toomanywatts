// SPDX-License-Identifier: Apache-2.0
/*
 * Run only the checks that this branch's changes can break: types, lint on the changed files,
 * the architecture tests, the related unit tests and the matching browser specs.
 *
 *   npm run test:impacted [-- --base=<commit>] [--list] [--no-e2e]
 *
 * Compares with origin/main and counts changes that are not committed yet. CI still runs everything.
 */
import { spawn, spawnSync } from 'node:child_process';
import { freemem } from 'node:os';
import { plan } from './lib/impact.mjs';

const args = process.argv.slice(2);
const base =
	args.find((arg) => arg.startsWith('--base='))?.slice('--base='.length) ?? 'origin/main';
const unknown = args.filter((arg) => !/^--(base=.+|list|no-e2e)$/.test(arg));
if (unknown.length) throw Error(`Unknown option: ${unknown.join(' ')}`);

/** @param {string[]} argv */
function git(...argv) {
	const result = spawnSync('git', argv, { encoding: 'utf8', maxBuffer: 2 ** 28 });
	if (result.status !== 0) throw Error(result.stderr.trim() || `git ${argv[0]} failed`);
	return result.stdout.split(argv.includes('-z') ? '\0' : '\n').filter(Boolean);
}
const [from = base] = git('merge-base', 'HEAD', base);
const changed = [
	...new Set([
		...git('diff', '-z', '--name-only', '--no-renames', from),
		...git('ls-files', '-z', '--others', '--exclude-standard')
	])
];
const todo = plan(changed);
const e2e = args.includes('--no-e2e') ? [] : todo.e2e;

console.log(`${changed.length} changed files since ${base} (${from.slice(0, 8)})`);
console.log(`Unit tests: ${todo.allUnit ? 'all' : todo.unit.length ? 'related' : 'none'}`);
console.log(`Browser specs: ${e2e.join(', ') || 'none'}`);
if (todo.pwa) console.log('Also touches the offline build: CI runs those tests (test:e2e:pwa).');
if (args.includes('--list') || !changed.length) process.exit(0);

/** @typedef {{ name: string, command: string, argv: string[] }} Step */
/** @param {string} name @param {string} command @param {string[]} argv @returns {Step} */
const step = (name, command, ...argv) => ({ name, command, argv });

/**
 * Run one step and report its time. With `quiet` the output waits until the end, so that steps
 * running side by side do not mix their lines.
 * @param {Step} todo
 * @param {boolean} quiet
 * @returns {Promise<boolean>}
 */
const run = ({ name, command, argv }, quiet) =>
	new Promise((resolve) => {
		const start = Date.now();
		const child = spawn(command, argv, { stdio: quiet ? 'pipe' : 'inherit' });
		let output = '';
		for (const stream of [child.stdout, child.stderr])
			stream?.on('data', (data) => (output += String(data)));
		child.on('error', (error) => (output += error.message));
		child.on('close', (code) => {
			const seconds = ((Date.now() - start) / 1000).toFixed(0);
			console.log(`${output}${code === 0 ? 'Passed' : 'FAILED'}: ${name} (${seconds} s)\n`);
			resolve(code === 0);
		});
	});

const checks = [step('architecture tests', 'vitest', 'run', 'tests/agentic')];
if (todo.types)
	checks.push(step('types', 'svelte-check', '--tsconfig', './tsconfig.json', '--output', 'human'));
if (todo.lint.length) checks.push(step('lint', 'eslint', '--no-warn-ignored', '--', ...todo.lint));
if (todo.allUnit) checks.push(step('unit tests', 'vitest', 'run', 'src'));
else if (todo.unit.length)
	checks.push(
		step('related unit tests', 'vitest', 'related', '--run', '--passWithNoTests', ...todo.unit)
	);

if (todo.types) spawnSync('svelte-kit', ['sync'], { stdio: 'inherit' });
// Side by side needs about 4 GB; with less, one after another is faster than swapping.
const together = freemem() > 4 * 2 ** 30;
/** @type {boolean[]} */
const results = [];
if (together) results.push(...(await Promise.all(checks.map((check) => run(check, true)))));
else for (const check of checks) results.push(await run(check, false));

if (results.includes(false)) {
	if (e2e.length) console.log('Browser specs not run: fix the failures above first.');
	process.exit(1);
}
if (e2e.length) {
	const files = e2e.map((name) => `e2e/${name}.spec.ts`);
	if (!(await run(step('browser specs', 'playwright', 'test', ...files), false))) process.exit(1);
}
