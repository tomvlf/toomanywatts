// SPDX-License-Identifier: Apache-2.0
/**
 * @file Renders the welcome page in every language. The template scripts/welcome/page.html
 * carries {{key}} placeholders; the message modules of src/lib/contexts/app-shell/ui/messages/
 * welcome/ supply the words. Run: npm run welcome-i18n. scripts/finalize.mjs refuses stale
 * copies, as with land.js. Keys ending in _html carry reviewed inline markup and are injected
 * raw; every other value is HTML-escaped. Asset addresses in the template are root-absolute,
 * so the copies under /welcome/fr/ and /welcome/nl/ resolve the same files.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { en } from '../src/lib/contexts/app-shell/ui/messages/welcome/en.ts';
import { fr } from '../src/lib/contexts/app-shell/ui/messages/welcome/fr.ts';
import { nl } from '../src/lib/contexts/app-shell/ui/messages/welcome/nl.ts';

/** Every language the welcome page ships, with its output file and canonical address. */
export const LOCALES = [
	{ code: 'en', messages: en, out: 'static/welcome.html', url: 'https://toomanywatts.eu/welcome' },
	{
		code: 'fr',
		messages: fr,
		out: 'static/welcome/fr/index.html',
		url: 'https://toomanywatts.eu/welcome/fr/'
	},
	{
		code: 'nl',
		messages: nl,
		out: 'static/welcome/nl/index.html',
		url: 'https://toomanywatts.eu/welcome/nl/'
	}
];

/** HTML-escape a plain message value; _html values skip this (reviewed markup). */
const escape = (value) =>
	value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');

/** The template with one locale's words filled in. Throws on a key no catalog carries. */
export function renderLocale(code) {
	const locale = LOCALES.find((one) => one.code === code);
	if (!locale) throw Error(`Unknown welcome locale: ${code}`);
	const template = readFileSync('scripts/welcome/page.html', 'utf8');
	return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
		if (key === 'lang') return locale.code;
		if (key === 'url') return locale.url;
		if (key.startsWith('current_'))
			return key === `current_${locale.code}` ? 'aria-current="true"' : '';
		const value = locale.messages[key];
		if (value === undefined) throw Error(`Missing welcome message "${key}" in ${locale.code}`);
		return key.endsWith('_html') ? value : escape(value);
	});
}

/** Write every locale's page. */
export function writeAll() {
	for (const locale of LOCALES) {
		const out = resolve(locale.out);
		mkdirSync(dirname(out), { recursive: true });
		writeFileSync(out, renderLocale(locale.code));
	}
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invoked) writeAll();
