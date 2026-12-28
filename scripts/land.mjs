// SPDX-License-Identifier: Apache-2.0
/*
 * The one way into main: take in the newest main, run the checks this branch can break, open a
 * pull request, wait until CI is green, merge. Broken work never reaches main or the live site.
 * `npm run land` holds the "land" lock until the end, so two agents never do this at the same time
 * and what CI tested is exactly what main becomes.
 *
 *   npm run land [-- --title=<title>] [--body-file=<file>] [--no-push]
 *
 * Merging also deploys the site, so run it only when the user asks to push. It takes longer than
 * ten minutes when others are waiting too: run it in the background.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// `npm run land` exports the resolved npm config as npm_config_* environment variables. A child
// `npm ci` then reads npm_config_allow_scripts as CLI-level policy and refuses the project
// install (npm 11.19, EALLOWSCRIPTS) — this crashed every land whose merge changed the lockfile
// for users with allow-scripts in ~/.npmrc. The child re-reads .npmrc itself, so drop the
// inherited copy: the user's allow-scripts policy still applies via the .npmrc layer (disallowed
// scripts are skipped with a warning instead of crashing the land).
for (const key of Object.keys(process.env))
	if (/^npm_config_allow_scripts$/i.test(key)) delete process.env[key];

const args = process.argv.slice(2);
const option = (/** @type {string} */ name) =>
	args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const unknown = args.filter((arg) => !/^--(no-push|title=.+|body-file=.+)$/.test(arg));

/** @param {string} message @returns {never} */
function stop(message) {
	console.error(message);
	process.exit(1);
}
/** Run and return what it printed. @param {string} command @param {string[]} argv */
function read(command, ...argv) {
	const result = spawnSync(command, argv, { encoding: 'utf8' });
	return {
		ok: result.status === 0,
		text: (result.stdout ?? '').trim(),
		error: result.stderr ?? ''
	};
}
/** Run with its output on screen. @param {string} command @param {string[]} argv */
const show = (command, ...argv) => spawnSync(command, argv, { stdio: 'inherit' }).status === 0;
const wait = (/** @type {number} */ seconds) =>
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, seconds * 1000);
const lockfile = () => readFileSync('package-lock.json', 'utf8');
const fetchMain = () => show('git', 'fetch', '--quiet', 'origin', 'main');

if (unknown.length) stop(`Unknown option: ${unknown.join(' ')}`);
const branch = read('git', 'branch', '--show-current').text;
if (!branch || branch === 'main') stop('Land from a branch in your own worktree, not from main.');
if (read('git', 'status', '--porcelain').text)
	stop('Commit or remove your changes first; only committed work can land.');
const push = !args.includes('--no-push');
if (push && !read('gh', 'auth', 'status').ok)
	stop('The GitHub CLI is missing or not signed in: run `gh auth login` first.');

/** The open pull request of this branch, made when there is none. @returns {string} its address */
function pullRequest() {
	const query = ['--head', branch, '--base', 'main', '--state', 'open', '--json', 'url'];
	const open = read('gh', 'pr', 'list', ...query, '--jq', '.[0].url // ""');
	if (!open.ok) stop(`Could not ask GitHub for the pull request: ${open.error}`);
	if (open.text) return open.text;
	const log = ['log', '--reverse', '--no-merges', 'origin/main..HEAD'];
	const subjects = read('git', ...log, '--format=%s').text.split('\n');
	const title = option('title') ?? subjects[0] ?? branch;
	const file = option('body-file');
	const body = file ? ['--body-file', file] : ['--body', subjects.map((s) => `- ${s}`).join('\n')];
	const made = read(
		'gh',
		'pr',
		'create',
		'--base',
		'main',
		'--head',
		branch,
		'--title',
		title,
		...body
	);
	if (!made.ok) stop(`Could not open the pull request: ${made.error}`);
	return made.text.split('\n').at(-1) ?? '';
}

/** Wait for the CI run of exactly this commit; false when it did not pass. @param {string} commit */
function ciPasses(commit) {
	const find = [
		'run',
		'list',
		'--workflow',
		'ci.yml',
		'--event',
		'pull_request',
		'--commit',
		commit
	];
	let id = '';
	for (let tries = 0; !id && tries < 30; tries++) {
		if (tries) wait(5);
		id = read(
			'gh',
			...find,
			'--limit',
			'1',
			'--json',
			'databaseId',
			'--jq',
			'.[0].databaseId // ""'
		).text;
	}
	if (!id) stop('CI did not start for this commit; nothing was merged.');
	console.log(`Waiting for CI (run ${id}), usually 3 to 4 minutes.`);
	const state = ['run', 'view', id, '--json', 'status,conclusion,url'];
	// Asked again and again, so a short network failure does not count as a result.
	for (let tries = 0; tries < 180; tries++) {
		const run = read('gh', ...state, '--jq', '[.status, .conclusion, .url] | join(" ")');
		const [status, conclusion, url] = run.text.split(' ');
		if (run.ok && status === 'completed') {
			console.log(`CI: ${conclusion} ${url}`);
			return conclusion === 'success';
		}
		wait(10);
	}
	return stop('CI took longer than 30 minutes; nothing was merged.');
}

// Somebody may still change main without this script meanwhile: then test the new combination.
for (let attempt = 1; attempt <= 3; attempt++) {
	if (!fetchMain()) stop('Could not reach GitHub; nothing was merged.');
	const before = lockfile();
	if (!show('git', 'merge', '--no-edit', 'origin/main'))
		stop('The merge needs you: resolve it, commit, and run this again. Main is unchanged.');
	if (lockfile() !== before && !show('npm', 'ci')) stop('npm ci failed; main is unchanged.');
	if (read('git', 'diff', '--quiet', 'origin/main', 'HEAD').ok) {
		console.log(`${branch} has nothing that main lacks.`);
		process.exit(0);
	}
	if (!show('npm', 'run', 'test:impacted')) stop('Checks failed; main is unchanged.');
	if (!push) {
		console.log(`${branch} is ready to land; nothing was pushed (--no-push).`);
		process.exit(0);
	}
	const commit = read('git', 'rev-parse', 'HEAD').text;
	if (!show('git', 'push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`))
		stop(`Could not push ${branch}; main is unchanged.`);
	const url = pullRequest();
	console.log(`Pull request: ${url}`);
	if (!ciPasses(commit))
		stop(
			`CI is not green; main is unchanged. Fix it, or rerun a chance failure with \`gh run rerun --failed\`, and run this again: ${url}`
		);
	if (!fetchMain()) stop(`Could not reach GitHub; nothing was merged: ${url}`);
	if (!read('git', 'merge-base', '--is-ancestor', 'origin/main', 'HEAD').ok) {
		console.log('Main moved while CI ran. Taking it in and testing again.');
		continue;
	}
	if (!show('gh', 'pr', 'merge', url, '--merge', '--match-head-commit', commit))
		stop(`GitHub refused the merge; main is unchanged: ${url}`);
	console.log(`${branch} is on main, and the site is being deployed.`);
	process.exit(0);
}
stop('Main kept moving; nothing was merged. Run this again.');
