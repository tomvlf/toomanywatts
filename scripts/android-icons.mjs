// SPDX-License-Identifier: Apache-2.0
/**
 * @file Copies the app icon into the Android launcher resource folders.
 *
 * The native project is pushed as text only, so the launcher bitmaps are generated
 * here from the checked-in static icon instead of being committed under android/.
 * `android:build` and the Android CI workflow both run this before Gradle.
 */

import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const res = 'android/app/src/main/res';
const icon = 'static/icons/1024.png';
// Git does not track empty directories, so a fresh checkout has no mipmap folders:
// create them instead of looking for existing ones.
const densities = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];

for (const density of densities) {
	const target = join(res, `mipmap-${density}`);
	mkdirSync(target, { recursive: true });
	for (const name of ['ic_launcher.png', 'ic_launcher_round.png'])
		copyFileSync(icon, join(target, name));
}

console.log('Android launcher icons copied from static/icons/1024.png');
