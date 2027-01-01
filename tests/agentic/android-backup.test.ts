// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const MAIN = 'android/app/src/main';

it("keeps training data out of Android's own backup", () => {
	const manifest = readFileSync(`${MAIN}/AndroidManifest.xml`, 'utf8');
	expect(manifest).toContain('android:allowBackup="false"');
	expect(manifest).toContain('android:dataExtractionRules="@xml/data_extraction_rules"');
	const rules = readFileSync(`${MAIN}/res/xml/data_extraction_rules.xml`, 'utf8');
	expect(rules).not.toContain('<include');
	for (const way of ['cloud-backup', 'device-transfer']) {
		const part = new RegExp(`<${way}>([^]*?)</${way}>`).exec(rules)?.[1] ?? '';
		// The browser storage of the app lives under root.
		for (const domain of ['root', 'file', 'database', 'sharedpref', 'external'])
			expect(part, `${way}: ${domain}`).toContain(`<exclude domain="${domain}" path="." />`);
	}
});
