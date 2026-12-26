// SPDX-License-Identifier: Apache-2.0
/*
 * Run a heavy command while holding a lock that all worktrees of this repository share, so that
 * several agents wait for each other instead of filling the memory together.
 *
 *   node scripts/one-at-a-time.mjs [--lock=name] <command> [arguments]
 *
 * The lock lives in the shared .git folder. The process that runs the command holds it, so a
 * crash always releases it. CI has a machine of its own and skips the lock.
 */
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { availableParallelism, constants, freemem } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const self = fileURLToPath(import.meta.url);
const args = process.argv.slice(2);
const holding = args[0] === '--holding' && args.shift();
const name = args[0]?.startsWith('--lock=') ? args.shift()?.slice('--lock='.length) : 'tests';
const [command, ...rest] = args;
if (!command) throw Error('Usage: node scripts/one-at-a-time.mjs [--lock=name] <command>');

const held = `TMW_LOCK_${name?.toUpperCase()}`;
const git = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
	encoding: 'utf8'
});
const lock = git.status === 0 ? path.join(git.stdout.trim(), `tmw-${name}.lock`) : null;
const hasFlock = spawnSync('flock', ['--version']).status === 0;

/** A port nobody uses, so a browser run never meets another worktree's dev server. */
const freePort = () =>
	/** @type {Promise<number>} */ (
		new Promise((resolve, reject) => {
			const server = createServer().once('error', reject);
			server.listen(0, () => {
				const address = server.address();
				server.close(() => resolve(typeof address === 'object' && address ? address.port : 5174));
			});
		})
	);

/** As many test workers as the free memory carries; a value set by hand wins. */
async function limits() {
	const gigabytes = freemem() / 2 ** 30;
	const fit = (/** @type {number} */ each, /** @type {number} */ most) =>
		String(Math.max(1, Math.min(most, Math.floor(gigabytes / each))));
	return {
		VITEST_MAX_WORKERS: fit(0.5, Math.max(1, Math.floor(availableParallelism() / 2))),
		E2E_WORKERS: fit(1, 4),
		E2E_PORT: String(await freePort())
	};
}

/**
 * @param {string} file
 * @param {string[]} argv
 * @param {NodeJS.ProcessEnv} env
 * @param {boolean} group stop the command together with everything it started
 */
function run(file, argv, env, group = false) {
	const child = spawn(file, argv, { stdio: 'inherit', env, detached: group });
	for (const signal of /** @type {const} */ (['SIGINT', 'SIGTERM', 'SIGHUP']))
		process.on(signal, () => {
			if (group && child.pid) process.kill(-child.pid, signal);
			else child.kill(signal);
		});
	child.on('error', (error) => {
		console.error(error.message);
		process.exit(127);
	});
	child.on('exit', (code, signal) =>
		process.exit(code ?? 128 + (signal ? constants.signals[signal] : 0))
	);
}

if (holding) {
	if (lock) writeFileSync(`${lock}.holder`, `${process.cwd()}: ${args.join(' ')}`);
	run(command, rest, { ...(await limits()), ...process.env });
} else if (process.env.CI || process.env[held] || !lock || !hasFlock) {
	if (!process.env.CI && !process.env[held])
		console.error('No shared lock here (needs git and flock); running without it.');
	run(command, rest, process.env);
} else {
	if (spawnSync('flock', ['--nonblock', lock, 'true']).status !== 0) {
		let holder = 'another run';
		try {
			holder = readFileSync(`${lock}.holder`, 'utf8');
		} catch {
			// The holder has not written its name yet.
		}
		console.error(`Waiting for the ${name} lock, held by ${holder}`);
	}
	const env = { ...process.env, [held]: '1' };
	const inner = [lock, process.execPath, self, '--holding', `--lock=${name}`, ...args];
	run('flock', inner, env, true);
}
