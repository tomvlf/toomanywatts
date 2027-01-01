// SPDX-License-Identifier: Apache-2.0
/**
 * @file The contract of the native RideRecorder plugin and how the shell exposes it.
 * The Java side lives in android/; the shapes mirror the outdoor domain so the
 * gateways can share them. No Capacitor import: the native shell injects the plugin
 * into the global, which keeps the web bundle free of the native runtime. Every method takes one
 * object: that is all the bridge hands over.
 */

/** One recorded position on the device clock. */
export type RecorderFix = {
	at: number;
	lat: number;
	lng: number;
	accuracy: number | null;
	elevation: number | null;
	speedMps: number | null;
};

/** Why the native side could not deliver, using the outdoor domain's reasons. */
export type RecorderFailure = { reason: 'refused' | 'unavailable' | 'timeout'; message: string };

/** A native result: a value on success, a reasoned failure on error. */
export type RecorderResult<T> = { ok: true; value: T } | { ok: false; error: RecorderFailure };

/** The native ride recorder, as injected by the Android shell into `Capacitor.Plugins`. */
export interface RideRecorderPlugin {
	/** Start recording in the foreground service; permissions are requested natively. */
	start(options: { highAccuracy: boolean }): Promise<RecorderResult<undefined>>;
	/** Stop recording; the service ends when no session needs it. */
	stop(): Promise<RecorderResult<undefined>>;
	/** One low-power position without starting a recording session. */
	locate(): Promise<RecorderResult<{ lat: number; lng: number }>>;
	/** Whether the service is recording, and since when (device clock). */
	status(): Promise<{ recording: boolean; since: number | null }>;
	/** Ask for the location permission explicitly. */
	requestPermissions(): Promise<{ granted: boolean }>;
	/** Every fix after a device timestamp, oldest first; the service forgets the earlier ones. */
	drain(options: { afterTimestamp: number }): Promise<{ fixes: RecorderFix[] }>;
	/** Says that there are new fixes to drain, or that location was turned off during the recording. */
	addListener(
		event: 'fix' | 'locationOff',
		listener: () => void
	): Promise<{ remove(): void }>;
	/** Keep (or release) the screen on; a refusal is reported, never fatal. */
	setScreenOn(options: { on: boolean }): Promise<RecorderResult<undefined>>;
}

/** The plugin injected by a native shell, or undefined in a plain browser. */
export function recorderPlugin(
	global: unknown = globalThis
): RideRecorderPlugin | undefined {
	return (global as { Capacitor?: { Plugins?: { RideRecorder?: RideRecorderPlugin } } })
		.Capacitor?.Plugins?.RideRecorder;
}
