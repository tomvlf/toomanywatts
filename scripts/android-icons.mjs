// SPDX-License-Identifier: Apache-2.0
/**
 * @file Copies the app icon into the Android launcher resource folders.
 *
 * The native project is pushed as text only, so the launcher bitmaps are generated
 * here from the checked-in static icon instead of being committed under android/.
 * `android:build` and the Android CI workflow both run this before Gradle.
 */

import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const res = 'android/app/src/main/res';
const icon = 'static/icons/1024.png';

for (const dir of readdirSync(res, { withFileTypes: true })) {
	if (!dir.isDirectory() || !dir.name.startsWith('mipmap-')) continue;
	const target = join(res, dir.name);
	mkdirSync(target, { recursive: true });
	for (const name of ['ic_launcher.png', 'ic_launcher_round.png'])
		copyFileSync(icon, join(target, name));
}

console.log('Android launcher icons copied from static/icons/1024.png');
