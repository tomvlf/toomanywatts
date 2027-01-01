// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const MAIN = 'android/app/src/main';
const read = (file: string) => readFileSync(`${MAIN}/${file}`, 'utf8');
/** What a rules file lets Android copy. */
const includes = (xml: string) => [...xml.matchAll(/<include [^>]*>/g)].map(([tag]) => tag);
const FOLDER = 'domain="file" path="android-backup/"';

it("lets Android's own backup copy only the folder the athlete fills by choice", () => {
	const manifest = read('AndroidManifest.xml');
	expect(manifest).toContain('android:dataExtractionRules="@xml/data_extraction_rules"');
	expect(manifest).toContain('android:fullBackupContent="@xml/backup_rules"');
	// A missing section, or one without an include, would copy everything.
	const rules = read('res/xml/data_extraction_rules.xml');
	for (const way of ['cloud-backup', 'device-transfer']) {
		const part = new RegExp(`<${way}[^>]*>([^]*?)</${way}>`).exec(rules)?.[1] ?? '';
		expect(includes(part), way).toEqual([`<include ${FOLDER} />`]);
	}
	expect(rules).toContain('<cloud-backup disableIfNoEncryptionCapabilities="true">');
});

it('asks for encryption or a direct copy on Android 9 to 11, and copies nothing on Android 8', () => {
	expect(includes(read('res/xml-v28/backup_rules.xml'))).toEqual([
		`<include ${FOLDER} requireFlags="clientSideEncryption" />`,
		`<include ${FOLDER} requireFlags="deviceToDeviceTransfer" />`
	]);
	const old = read('res/xml/backup_rules.xml');
	expect(includes(old)).toEqual([]);
	// The browser storage of the app lives under root.
	for (const domain of ['root', 'file', 'database', 'sharedpref', 'external'])
		expect(old).toContain(`<exclude domain="${domain}" path="." />`);
});

it('registers the plugin that fills the folder, before the web view starts', () => {
	const activity = read('java/app/toomanywatts/tmw/MainActivity.java');
	expect(activity).toMatch(/registerPlugin\(PhoneBackupPlugin\.class\);\s+super\.onCreate/);
	const plugin = read('java/app/toomanywatts/tmw/PhoneBackupPlugin.java');
	expect(plugin).toContain('"android-backup"');
	expect(plugin).toContain('getNoBackupFilesDir()');
});
