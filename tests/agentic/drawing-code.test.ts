// SPDX-License-Identifier: Apache-2.0
/**
 * @file Checks the drawing code in src/lib/ui/art. It is plain JavaScript made from the
 * prototypes, so the normal type check passes it by: here a misspelled helper, a color that does
 * not exist or a drawing that its description forgot is found before a page draws it.
 */

import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const folder = 'src/lib/ui/art';
const names = readdirSync(folder).filter((file) => file.endsWith('.js'));

/** Names that do not exist, things that are no function, wrong imports and too few arguments. */
const MISTAKES = new Set([2304, 2305, 2339, 2349, 2451, 2551, 2552, 2555, 2613, 2614, 2724]);

const options: ts.CompilerOptions = {
	allowJs: true,
	checkJs: true,
	noEmit: true,
	target: ts.ScriptTarget.ESNext,
	module: ts.ModuleKind.ESNext,
	moduleResolution: ts.ModuleResolutionKind.Bundler,
	lib: ['lib.esnext.d.ts', 'lib.dom.d.ts'],
	types: []
};

describe('the drawing code', () => {
	it('uses only helpers, colors and parts that exist', () => {
		const host = ts.createCompilerHost(options);
		// The drawings are checked against each other, not against their short descriptions.
		const { fileExists } = host;
		host.fileExists = (file) =>
			!(file.includes(folder) && file.endsWith('.d.ts')) && fileExists.call(host, file);
		const program = ts.createProgram(
			names.map((name) => resolve(folder, name)),
			options,
			host
		);
		// A scene or a person that one drawing adds to the shared list of another.
		const added = new Set(
			names.flatMap((name) =>
				Array.from(
					ts.sys.readFile(join(folder, name))!.matchAll(/\b[A-Z]+\.([a-z]+) = /g),
					([, part]) => `Property '${part}' does not exist`
				)
			)
		);
		const mistakes = ts
			.getPreEmitDiagnostics(program)
			.filter(({ code, file }) => MISTAKES.has(code) && file?.fileName.includes(folder))
			.map(({ file, start, messageText }) => {
				const { line } = file!.getLineAndCharacterOfPosition(start ?? 0);
				const what = ts.flattenDiagnosticMessageText(messageText, ' ').slice(0, 90);
				return { where: `${file!.fileName.split('/').at(-1)}:${line + 1}`, what };
			})
			// A helper that may be left out (`on = null`) counts as never there.
			.filter(({ what }) => !what.includes("Type 'never' has no call"))
			.filter(({ what }) => ![...added].some((part) => what.startsWith(part)));
		expect(mistakes).toEqual([]);
	}, 60_000);

	it.each(names)('describes exactly what %s offers', async (name) => {
		const description = join(folder, name.replace(/\.js$/, '.d.ts'));
		expect(existsSync(description)).toBe(true);
		const offered = (path: string) => {
			const source = ts.createSourceFile(
				path,
				ts.sys.readFile(path)!,
				ts.ScriptTarget.ESNext,
				true
			);
			return source.statements
				.filter(
					(node) =>
						ts.canHaveModifiers(node) &&
						ts.getModifiers(node)?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword)
				)
				.flatMap((node) =>
					ts.isVariableStatement(node)
						? node.declarationList.declarations.map(({ name }) => name.getText(source))
						: ts.isFunctionDeclaration(node)
							? [node.name!.text]
							: []
				)
				.sort();
		};
		expect(offered(description)).toEqual(offered(join(folder, name)));
	});
});
