// SPDX-License-Identifier: Apache-2.0
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { files } from './files';

/**
 * The Android app has two sides that no compiler compares: what the app calls and what Java offers.
 * The stand-ins in the unit tests copy what the app expects, so only this test sees a difference.
 */
const java = 'android/app/src/main/java/app/toomanywatts/tmw';
/** Java without comments, by plugin name. */
const native = new Map(
	readdirSync(java).flatMap((file) => {
		const code = readFileSync(`${java}/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
		const name = code.match(/@CapacitorPlugin\(\s*name = "(\w+)"/)?.[1];
		return name ? [[name, { file, code }] as const] : [];
	})
);
/** What the app calls: every `interface <Name>Plugin`, with its methods and the keys of their object. */
const called = new Map(
	files.flatMap(({ file, code }) =>
		/\.test\.ts$/.test(file)
			? []
			: [...code.matchAll(/export interface (\w+)Plugin \{([\s\S]*?)\n\}/g)].map(
					([, name, body]) => [name!, { file, body: body!, whole: code }] as const
				)
	)
);
/** The methods of one interface: name and what stands between its brackets. */
const methods = (body: string) =>
	[...body.matchAll(/^\t(\w+)\(([\s\S]*?)\): Promise</gm)].map(([, name, given]) => ({
		name: name!,
		given: given!.trim()
	}));

it('registers every native part before the app starts', () => {
	const main = readFileSync(`${java}/MainActivity.java`, 'utf8');
	const start = main.slice(0, main.indexOf('super.onCreate'));
	expect(native.size).toBeGreaterThan(0);
	for (const { file } of native.values())
		expect(start, file).toContain(`registerPlugin(${file.replace('.java', '.class')})`);
});

it('finds every native part that the app calls, and the other way round', () => {
	// The screen lock looks at one method of the recorder.
	const names = [...called.keys()].filter((name) => name !== 'ScreenOn');
	expect(names.sort()).toEqual([...native.keys()].sort());
});

it('calls only methods that Java has, each with one object of the keys that Java reads', () => {
	for (const [name, { body, whole }] of called) {
		const code = native.get(name === 'ScreenOn' ? 'RideRecorder' : name)!.code;
		for (const method of methods(body)) {
			if (method.name === 'addListener') continue;
			const where = `${name}.${method.name}`;
			expect(code, where).toMatch(
				new RegExp(`@PluginMethod\\s+public void ${method.name}\\(PluginCall call\\)`)
			);
			// The bridge hands over one object and drops everything after it.
			expect(method.given, where).toMatch(/^$|^options: (\{[^{}]*\}|[A-Z]\w+( & \{[^{}]*\})?)$/);
			const type = method.given.match(/^options: ([A-Z]\w+)/)?.[1];
			const shape = type
				? (whole.match(new RegExp(`type ${type} = \\{([^}]*)\\}`))?.[1] ?? '')
				: '';
			for (const [, key] of `${shape};${method.given.replace(/^options/, '')}`.matchAll(/(\w+)\??: /g))
				expect(code, `${where} ${key}`).toMatch(new RegExp(`(get|opt)\\w+\\("${key}"`));
		}
	}
});

it('listens only to events that Java sends', () => {
	for (const [name, { body }] of called) {
		const code = native.get(name)?.code ?? '';
		for (const [, events] of body.matchAll(/event: ((?:'\w+'(?: \| )?)+)/g))
			for (const event of events!.match(/\w+/g)!)
				expect(code, `${name} ${event}`).toContain(`notifyListeners("${event}"`);
	}
});

it('has every native text in the three languages', () => {
	const names = (folder: string) =>
		[
			...readFileSync(`android/app/src/main/res/${folder}/strings.xml`, 'utf8').matchAll(/name="(\w+)"/g)
		].map(([, name]) => name);
	const own = ['app_name', 'title_activity_main', 'package_name', 'custom_url_scheme'];
	const english = names('values').filter((name) => !own.includes(name!));
	expect(names('values-nl')).toEqual(english);
	expect(names('values-fr')).toEqual(english);
});
