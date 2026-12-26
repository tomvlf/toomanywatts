// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gathers the licenses of all programs that the app contains into one file.
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Served at /licenses.txt and precached by the service worker; Settings links to it. */
export const LICENSES_FILE = 'static/licenses.txt';
/** The list of programs the app thanks. */
const CREDITS = 'src/lib/contexts/app-shell/domain/credits.json';
/** The names a license file can have. */
const LICENSE_FILE = /^(licen[cs]e|copying)(\.(md|txt))?$/i;
/** The line between two licenses. */
const RULE = '='.repeat(78);

/**
 * Keep a text's own indentation; drop only surrounding blank lines and CRLF.
 * @param {string} path
 */
const read = (path) =>
	readFileSync(path, 'utf8').replace(/\r\n/g, '\n').replace(/^\n+/, '').trimEnd();

/**
 * The license file an npm package ships, which its license requires us to pass on.
 * @param {string} name
 */
function packageLicense(name) {
	const dir = join('node_modules', name);
	const file = readdirSync(dir).find((entry) => LICENSE_FILE.test(entry));
	if (!file) throw Error(`${name} ships no license file; add its text under licenses/`);
	return read(join(dir, file));
}

/** @param {string} title @param {string} body */
const section = (title, body) => `${RULE}\n${title}\n${RULE}\n\n${body}\n`;

/**
 * Every license and notice the shipped app must carry, from credits.json: the app's own
 * license, upstream NOTICE files, the ported sources' license texts and each bundled
 * package's license file. Versions are left out so routine updates do not churn the file;
 * `npm run licenses` regenerates it and tests/agentic/license.test.ts fails when it is stale.
 */
export function licensesText() {
	const credits = JSON.parse(readFileSync(CREDITS, 'utf8'));
	const parts = [
		`${credits.app.name}: licenses and notices\n\n` +
			`${credits.app.name} is licensed under the Apache License 2.0. Source: ${credits.app.url}\n` +
			'It includes the data, adapted code and libraries below, each under its own license.\n',
		section(`${credits.app.name} (${credits.app.license})`, read('LICENSE'))
	];
	for (const entry of credits.data) {
		const lines = [`© ${entry.holder}. ${entry.use}`, entry.url];
		if (entry.notice) lines.push('', read(entry.notice));
		parts.push(section(`${entry.name} (${entry.license})`, lines.join('\n')));
	}
	for (const entry of credits.ported) {
		const lines = [`© ${entry.holder}. Adapted: ${entry.use}`, entry.url, ''];
		lines.push(entry.text ? read(entry.text) : `License text: ${entry.licenseUrl}`);
		parts.push(section(`${entry.name} (${entry.license})`, lines.join('\n')));
	}
	for (const library of credits.libraries)
		parts.push(
			section(
				`${library.name} (${library.license})`,
				`${library.url}\n\n${packageLicense(library.name)}`
			)
		);
	// A byte order mark, so browsers read the non-ASCII names as UTF-8 without a charset header.
	return `\uFEFF${parts.join('\n')}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	writeFileSync(LICENSES_FILE, licensesText());
	console.log(`Wrote ${LICENSES_FILE}`);
}
