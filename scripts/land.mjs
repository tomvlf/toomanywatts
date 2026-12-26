// SPDX-License-Identifier: Apache-2.0
/*
 * The one way into main: take in the newest main, run the checks this branch can break, push.
 * `npm run land` holds the "land" lock, so two agents never do this at the same time.
 *
 *   npm run land [-- --no-push]
 *
 * Pushing to main also starts the deployment, so run it only when the user asks to push.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const push = !process.argv.includes('--no-push');

/** @param {string} message */
function stop(message) {
	console.error(message);
	process.exit(1);
}
/** @param {string[]} argv */
const git = (...argv) => spawnSync('git', argv, { encoding: 'utf8' });
/** @param {string} command @param {string[]} argv */
const show = (command, ...argv) => spawnSync(command, argv, { stdio: 'inherit' }).status === 0;
const lockfile = () => readFileSync('package-lock.json', 'utf8');

const branch = git('branch', '--show-current').stdout.trim();
if (!branch || branch === 'main') stop('Land from a branch in your own worktree, not from main.');
if (git('status', '--porcelain').stdout.trim())
	stop('Commit or remove your changes first; only committed work can land.');

// Somebody may still push without this script while the checks run: then take that in as well.
for (let attempt = 1; attempt <= 3; attempt++) {
	if (!show('git', 'fetch', 'origin', 'main')) stop('Could not reach GitHub; nothing was pushed.');
	const before = lockfile();
	if (!show('git', 'merge', '--no-edit', 'origin/main'))
		stop('The merge needs you: resolve it, commit, and run this again. Nothing was pushed.');
	if (lockfile() !== before && !show('npm', 'ci')) stop('npm ci failed; nothing was pushed.');
	if (git('diff', '--quiet', 'origin/main', 'HEAD').status === 0) {
		console.log(`${branch} has nothing that main lacks.`);
		process.exit(0);
	}
	if (!show('npm', 'run', 'test:impacted')) stop('Checks failed; nothing was pushed.');
	if (!push) {
		console.log(`${branch} is ready to land; nothing was pushed (--no-push).`);
		process.exit(0);
	}
	if (show('git', 'push', 'origin', 'HEAD:main')) {
		console.log(`${branch} is on main. CI now runs every test; check that it turns green.`);
		process.exit(0);
	}
	console.log('The push was refused, probably because main moved. Trying again.');
}
stop('Main kept moving; nothing was pushed. Run this again.');
