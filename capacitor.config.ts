// SPDX-License-Identifier: Apache-2.0
/**
 * @file The native Android shell around the same static build the browser serves.
 * `webDir` is the adapter-static output (kit.config.js); the Android scheme stays HTTPS
 * so the WebView is a secure context like the browser target (AGENTS.md constraint 7),
 * and the meta CSP's `connect-src 'self'` keeps matching every allowed origin.
 */
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
	appId: 'app.toomanywatts.tmw',
	appName: 'Too Many Watts',
	webDir: 'build',
	backgroundColor: '#f4f7fa',
	server: {
		androidScheme: 'https'
	}
};

export default config;
