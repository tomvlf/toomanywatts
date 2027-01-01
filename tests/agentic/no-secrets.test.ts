// SPDX-License-Identifier: Apache-2.0
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/**
 * Owner requirement (proposals/intervals-oauth-connect IMPLEMENTATION.md phase 4 step 6): no
 * credential may ever sit in this repository. Three targeted nets, verified at zero false
 * positives on the current tree:
 *
 * A. Sensitive filenames (.dev.vars, key/pem/p12 files, id_rsa, .env other than the
 *    allowlisted examples) among committed and untracked-but-not-ignored files.
 * B. Literal secret assignments in text files: a quoted value assigned to a secret name
 *    (client_secret, access_token, …), or an unquoted INTERVALS_* / CLIENT_SECRET in
 *    env-file style. Values that are obviously fakes (test sentinels) are allowlisted.
 * C. .gitignore keeps .dev.vars and .env.* out of commits, so the local files a
 *    developer needs (wrangler secrets) can never be committed by a plain `git add .`.
 *
 * The file list is `git ls-files --cached --others --exclude-standard`: everything a plain
 * commit would take along, but not the ignored local secrets themselves.
 *
 * Deliberately NO generic high-entropy scan: the CSP hashes in scripts/finalize.mjs are
 * high-entropy by design and would false-positive. GitHub secret scanning with push
 * protection (owner action; .github is CODEOWNERS) is the independent second net.
 */

/** Everything a plain commit would take along, minus ignored local files. */
const committed = execSync('git ls-files --cached --others --exclude-standard', {
	encoding: 'utf8'
})
	.split('\n')
	.filter(Boolean);

/** Basenames that must never be committed. */
const SENSITIVE_NAME =
	/(\.dev\.vars$|\.(pem|key|p12|pfx|keystore|jks)$|^id_rsa|^\.env$|^\.env\.(?!example$|test$))/i;

/** Text files whose content is scanned; screenshots and other binaries are skipped. */
const TEXT_FILE =
	/\.(ts|mts|cts|svelte|js|mjs|cjs|json|md|markdown|css|html?|ya?ml|toml|txt|xml|gradle|properties|csv|svg|sh)$/i;
const TEXT_NAMES = new Set([
	'.gitignore',
	'.npmrc',
	'.env.example',
	'.env.test',
	'dockerfile',
	'caddyfile',
	'nginx.conf',
	'license',
	'makefile'
]);

/** Secret names whose literal value must never appear; env reads and variables are fine. */
const SECRET_NAMES =
	'client_secret|clientSecret|INTERVALS_CLIENT_SECRET|INTERVALS_ACCESS_TOKEN|access_token|accessToken|refresh_token|refreshToken|api_key|apiKey';
/** name := 'value' — the lookarounds keep `=== 'string'` type checks from matching. */
const QUOTED_ASSIGNMENT = new RegExp(
	`(?:${SECRET_NAMES})['"]?\\s*(?<![=!<>])[:=](?!=)\\s*['"]([^'"\\n]{6,})['"]`,
	'g'
);
/** NAME=value in env-file style, unquoted. */
const ENV_ASSIGNMENT =
	/(INTERVALS_CLIENT_SECRET|INTERVALS_ACCESS_TOKEN|CLIENT_SECRET)\s*=\s*([^\s#'"]{6,})/g;
/** Test sentinels and placeholders are allowed; real credentials never look like these. */
const OBVIOUS_FAKE =
	/never-real|not-real|fake|dummy|placeholder|example|sample|test|your-|xxx|changeme|redacted/i;

it('commits no sensitive filenames', () => {
	const violations = committed.filter((path) => SENSITIVE_NAME.test(path.split('/').pop() ?? path));
	expect(violations).toEqual([]);
});

it('commits no literal secret assignments', () => {
	const violations: string[] = [];
	for (const path of committed) {
		// A deleted file stays in the index until the deletion is staged.
		if (!existsSync(path)) continue;
		const name = path.split('/').pop() ?? path;
		if (!TEXT_FILE.test(path) && !TEXT_NAMES.has(name.toLowerCase())) continue;
		const source = readFileSync(path, 'utf8');
		for (const pattern of [QUOTED_ASSIGNMENT, ENV_ASSIGNMENT]) {
			for (const match of source.matchAll(pattern)) {
				// The last group is the value for both patterns (the env pattern also captures the name).
				const value = match[match.length - 1] ?? '';
				if (!OBVIOUS_FAKE.test(value)) violations.push(`${path}: ${match[0].slice(0, 60)}`);
			}
		}
	}
	expect(violations).toEqual([]);
});

it('gitignores the local secret files', () => {
	const gitignore = readFileSync('.gitignore', 'utf8');
	expect(gitignore).toMatch(/^\.dev\.vars$/m);
	expect(gitignore).toMatch(/^\.env\.\*$/m);
	expect(gitignore).toMatch(/^\.env$/m);
});
