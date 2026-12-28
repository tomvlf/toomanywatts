// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { files, root } from './files';

/**
 * R3 proof (proposals/intervals-oauth-connect README §6, threat T4): nothing the AI can see
 * or call can read the Intervals.icu connection. These rules fail the build when a future
 * tool, attachment kind, prompt field or import would change that.
 */

const chat = `${root}/ai-chat/`;
/** Words that would mean AI-reachable code can touch the Intervals.icu connection. */
const CONNECTION_WORDS =
	/tmw\.intervals|intervals|StoredCredential|StoredConnection|credentialSecret|accessToken|client_secret/i;
/** The same words inside the tool registries, where even a description must stay clean. */
const TOOL_WORDS =
	/credential|access_?token|api_?key|refresh_?token|client_?secret|intervals|connection|\btoken\b/i;

/** Strips comments, which may mention a module without using it. */
const code = (file: string) =>
	readFileSync(file, 'utf8')
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/^\s*\/\/.*$/gm, '');

it('keeps every AI-reachable file free of the Intervals.icu connection', () => {
	const violations: string[] = [];
	for (const { file, code: source, imports } of files) {
		if (!file.startsWith(chat)) continue;
		for (const path of imports)
			if (path.includes('integrations')) violations.push(`${file} imports ${path}`);
		if (CONNECTION_WORDS.test(source)) violations.push(`${file} mentions connection data`);
	}
	expect(violations).toEqual([]);
});

it('offers the model no tool that reads connection or credential data', () => {
	const names: string[] = [];
	// The registries are what the model sees; domain/ports.ts is left to the scan above
	// because it legitimately names the AI provider's own key connection.
	for (const file of [
		`${chat}infrastructure/acl/advisor-tools.ts`,
		`${chat}infrastructure/acl/write-tools.ts`
	]) {
		const source = code(file);
		expect(source, `${file} mentions connection data`).not.toMatch(TOOL_WORDS);
		names.push(...Array.from(source.matchAll(/\bname:\s*'([^']+)'/g), (match) => match[1]));
	}
	// Sanity: the extraction above really saw the registries, so the word scan above bit.
	for (const known of [
		'get_plan_calendar',
		'list_workouts',
		'list_goal_templates',
		'get_activity_summary',
		'get_planning_history',
		'create_plan',
		'revise_plan'
	])
		expect(names).toContain(known);
});

it('keeps the attachment kinds exactly workout, plan and activity', () => {
	const model = code(`${chat}domain/model.ts`);
	const ref = model.match(/export type AttachmentRef = Readonly<\{ kind: ([^;]+);/);
	expect(ref, 'AttachmentRef type not found').toBeTruthy();
	const kinds = new Set(Array.from(ref![1].matchAll(/'([a-z]+)'/g), (match) => match[1]));
	expect(kinds).toEqual(new Set(['workout', 'plan', 'activity']));
	// The reader handles exactly those kinds, so no fourth kind can slip in through the UI.
	const handled = new Set(
		Array.from(code(`${chat}infrastructure/acl/advisor-tools.ts`).matchAll(/case '([a-z]+)':/g), (match) => match[1])
	);
	expect(handled).toEqual(kinds);
});

it('keeps the system-prompt inputs exactly the moment, the weekday, the mode and the sports', () => {
	const prompt = code(`${chat}application/prompt.ts`);
	const facts = prompt.match(/export type PromptFacts = Readonly<\{([\s\S]*?)\}>;/);
	expect(facts, 'PromptFacts type not found').toBeTruthy();
	const keys = new Set(
		Array.from(facts![1].matchAll(/^\t(\w+)\??:/gm), (match) => match[1])
	);
	expect(keys).toEqual(new Set(['today', 'weekday', 'canSuggest', 'registry']));
});
