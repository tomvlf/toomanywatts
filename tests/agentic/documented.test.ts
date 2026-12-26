// SPDX-License-Identifier: Apache-2.0
/**
 * @file Keeps the code readable for people who do not program: every file says what it is for, and
 * every function and type has a comment in plain words. docs/code-guide.md shows the way around.
 */

import ts from 'typescript';
import { expect, it } from 'vitest';
import { files } from './files';

/**
 * Left out: test data, applied migrations (never edited again) and the service worker (changed
 * only after a person approves it, see .github/CODEOWNERS).
 */
const LEFT_OUT = /__fixtures__\/|\/persistence\/migrations\/|^src\/service-worker\.ts$/;
const documented = files.filter(({ file }) => !LEFT_OUT.test(file) && !file.endsWith('.d.ts'));

/** True when a comment stands before the code, next to the license line and the imports. */
function saysWhatItIsFor(source: string): boolean {
	const start = source
		.replace(/^\s*(\/\/ SPDX.*|<!-- SPDX[^>]*-->)\s*/, '')
		.replace(/^<script[^>]*>\s*/, '')
		.replace(/^((import|export)\b[^;]*\bfrom\s*['"][^'"]+['"];\s*)+/, '');
	return /@file|@component/.test(source) || /^(\/\*|\/\/|<!--)/.test(start);
}

/** The functions and types without a comment, as "file: name". */
function unexplained(file: string, source: string): string[] {
	const code = file.endsWith('.svelte')
		? Array.from(source.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g), (match) => match[1]).join(
				'\n'
			)
		: source;
	const tree = ts.createSourceFile(`${file}.ts`, code, ts.ScriptTarget.Latest, true);
	const found: string[] = [];
	const lineOf = (at: number) => tree.getLineAndCharacterOfPosition(at).line;
	const explained = (node: ts.Node) =>
		(ts.getLeadingCommentRanges(code, node.getFullStart()) ?? []).some(
			({ pos, end }) => !code.slice(pos, end).includes('SPDX')
		) ||
		!!ts.getTrailingCommentRanges(code, node.end)?.length ||
		// A short shape written inside another line is explained by the comment on that line.
		(ts.isMethodSignature(node) &&
			lineOf(node.getStart()) === lineOf(node.parent.getStart()) &&
			lineOf(node.end) === lineOf(node.parent.end));
	const visit = (node: ts.Node) => {
		let name: ts.Node | undefined;
		if (
			ts.isFunctionDeclaration(node) ||
			ts.isMethodDeclaration(node) ||
			ts.isMethodSignature(node) ||
			ts.isTypeAliasDeclaration(node) ||
			ts.isInterfaceDeclaration(node) ||
			ts.isClassDeclaration(node)
		)
			name = node.name;
		else if (ts.isVariableStatement(node)) {
			const [first] = node.declarationList.declarations;
			const value = first?.initializer;
			if (value && (ts.isArrowFunction(value) || ts.isFunctionExpression(value))) name = first.name;
		}
		if (name && !explained(node)) found.push(`${file}: ${name.getText()}`);
		ts.forEachChild(node, visit);
	};
	visit(tree);
	return found;
}

it('says at the top of every file what the file is for', () => {
	expect(documented.length).toBeGreaterThan(500);
	expect(
		documented.filter(({ source }) => !saysWhatItIsFor(source)).map(({ file }) => file)
	).toEqual([]);
});

it('explains every function and type in a comment', () => {
	expect(documented.flatMap(({ file, source }) => unexplained(file, source))).toEqual([]);
});

it('notices code without an explanation', () => {
	expect(
		saysWhatItIsFor("// SPDX-License-Identifier: Apache-2.0\nimport a from 'a';\nlet b;")
	).toBe(false);
	expect(
		unexplained('a.ts', '/** Why. */\nfunction a() {}\nconst b = () => 1;\ntype C = 1;')
	).toEqual(['a.ts: b', 'a.ts: C']);
	expect(unexplained('a.svelte', '<script>\nfunction a() {}\n</script>')).toEqual(['a.svelte: a']);
});
