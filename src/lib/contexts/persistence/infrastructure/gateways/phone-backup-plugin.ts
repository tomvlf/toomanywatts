// SPDX-License-Identifier: Apache-2.0
/**
 * @file The contract of the native PhoneBackup plugin: one file in the folder that Android's own
 * backup may copy. The Java side is `PhoneBackupPlugin.java`. No Capacitor import: the native shell
 * puts the plugin in the global, so the web bundle stays free of the native runtime.
 */

/** The native file, as the Android shell offers it in `Capacitor.Plugins`. */
export interface PhoneBackupPlugin {
	/** Whether the choice is on, and the size and time of the finished file; null without one. */
	info(): Promise<{ on: boolean; bytes: number | null; at: number | null }>;
	/** Remember the choice; a new phone starts with it off. */
	choose(options: { on: boolean }): Promise<void>;
	/** Start a new file beside the finished one. */
	begin(): Promise<void>;
	/** Add the next part, in base64. */
	append(options: { data: string }): Promise<void>;
	/** Put the new file in place, when it has this many bytes and the choice is on. */
	commit(options: { bytes: number; at: number }): Promise<void>;
	/** Switch off and delete the file. */
	remove(): Promise<void>;
	/** A part of the file, in base64; empty past its end. */
	read(options: { offset: number; length: number }): Promise<{ data: string }>;
}

/** The plugin of the Android app, or undefined in a browser and on Android 8. */
export const phoneBackupPlugin = (global: unknown = globalThis): PhoneBackupPlugin | undefined =>
	(global as { Capacitor?: { Plugins?: { PhoneBackup?: PhoneBackupPlugin } } }).Capacitor?.Plugins
		?.PhoneBackup;
