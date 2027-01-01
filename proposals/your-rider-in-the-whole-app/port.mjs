// SPDX-License-Identifier: Apache-2.0
/*
 * Copies the drawings of docs/prototypes/home into the app as src/lib/ui/art. Run it from the
 * worktree in which you build:
 *
 *   node proposals/your-rider-in-the-whole-app/port.mjs [name …]
 *
 * Without names it copies everything; with names (home library …) only those and what they need.
 * It also copies the type files, the Drawing component and its test from the kit folder beside it.
 * Running it twice gives the same files.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FROM = 'docs/prototypes/home/';
const TO = 'src/lib/ui/art/';
const KIT = fileURLToPath(new URL('kit/', import.meta.url));
/** Everything below this line belongs to the copied pages of the prototypes, not to the app. */
const MARK = '/* ==== Only for the copied pages';

/** App file: [prototype file, the name it exports]. */
const FILES = {
	draw: ['drawings.js', 'D'],
	figures: ['figures.js', 'F'],
	places: ['places.js', 'P'],
	people: ['people.js', 'B'],
	lands: ['lands.js', 'L'],
	home: ['picture.js', 'HOME'],
	library: ['app/library.js', 'LIBRARY'],
	posters: ['app/posters.js', 'POSTERS'],
	worlds: ['app/worlds.js', 'WORLDS'],
	time: ['app/time.js', 'TIME'],
	athlete: ['app/athlete.js', 'ATHLETE'],
	routes: ['app/routes.js', 'ROUTES'],
	train: ['app/train.js', 'TRAIN'],
	empty: ['app/empty.js', 'EMPTY'],
	welcome: ['app/welcome.js', 'WELCOME'],
	goals: ['app/goals.js', 'GOALS'],
	season: ['app/season.js', 'SEASON'],
	road: ['app/road.js', 'ROAD'],
	swimmers: ['../water/swimmers.js', 'W'],
	waters: ['../water/waters.js', 'WATERS'],
	water: ['../water/picture.js', 'WATER'],
	fronts: ['../water/fronts.js', 'FRONTS'],
	behind: ['../water/behind.js', 'AFT'],
	'water-posters': ['../water/posters.js', 'WATERPOSTERS'],
	'water-goals': ['../water/goals.js', 'WATERGOALS'],
	'water-library': ['../water/library.js', 'WATERLIB'],
	'water-time': ['../water/time.js', 'WATERTIME'],
	'water-train': ['../water/train.js', 'WATERTRAIN']
};

/** The code without comments, to see which other drawings it uses. */
const bare = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');

/** The app file made from one prototype file, and the names of the files it needs. */
function convert(name) {
	const [file, exported] = FILES[name];
	const source = readFileSync(FROM + file, 'utf8');
	const cut = source.indexOf(MARK);
	const code = (cut < 0 ? source : source.slice(0, cut)).trimEnd() + '\n';
	const start = `globalThis.${exported} = (() => {`;
	if (!code.includes(start)) throw new Error(`${file} does not start with ${start}`);
	const body = bare(code);
	const needs = Object.keys(FILES).filter(
		(other) =>
			other !== name && new RegExp(`(?<![\\w.$'"-])${FILES[other][1]}(?=[.;\\[])`).test(body)
	);
	const [license, ...rest] = code.split('\n');
	const imports = needs.map((other) => `import { ${FILES[other][1]} } from './${other}.js';\n`);
	const at = rest.findIndex((line) => line.startsWith(start));
	const words = rest
		.slice(0, at)
		.join('\n')
		.replace(/ ?Load after [^.]+\.js\./g, '')
		.trimEnd();
	const lines = [
		license,
		words,
		`// Copied from ${FROM}${file} by proposals/your-rider-in-the-whole-app/port.mjs.`,
		imports.join('').trimEnd(),
		`export const ${exported} = (() => {`,
		rest.slice(at + 1).join('\n')
	];
	return { text: lines.filter(Boolean).join('\n'), needs };
}

const wanted = process.argv.slice(2);
const unknown = wanted.filter((name) => !FILES[name]);
if (unknown.length) throw new Error(`Unknown: ${unknown.join(', ')}. Known: ${Object.keys(FILES)}`);
mkdirSync(TO, { recursive: true });
const todo = wanted.length ? [...wanted] : Object.keys(FILES);
const done = new Set();
while (todo.length) {
	const name = todo.shift();
	if (done.has(name)) continue;
	done.add(name);
	const { text, needs } = convert(name);
	writeFileSync(`${TO}${name}.js`, text);
	copyFileSync(`${KIT}art/${name}.d.ts`, `${TO}${name}.d.ts`);
	todo.push(...needs);
}
copyFileSync(`${KIT}Drawing.svelte`, 'src/lib/ui/art/Drawing.svelte');
copyFileSync(`${KIT}drawings.test.ts`, 'tests/agentic/drawings.test.ts');
console.log(`Copied to ${TO}: ${[...done].sort().join(', ')}`);
