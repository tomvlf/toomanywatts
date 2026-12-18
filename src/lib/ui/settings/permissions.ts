// SPDX-License-Identifier: Apache-2.0

/** What Settings can say about a browser permission without ever opening its prompt. */
export type PermissionState = 'granted' | 'denied' | 'ask' | 'off' | 'unsupported' | 'unknown';

/** One row of the permissions list in Settings: a browser permission and its current state. */
export interface PermissionRow {
	id: 'bluetooth' | 'location';
	label: string;
	state: PermissionState;
	/** The state in words, so it never depends on color or an icon. */
	value: string;
	/** What that means for riding, and the next step when something is blocked. */
	detail: string;
}

/** The slice of `navigator` the probe reads. None of these calls can show a prompt. */
export interface PermissionProbe {
	bluetooth?: { getAvailability?: () => Promise<boolean> };
	geolocation?: unknown;
	permissions?: {
		query: (descriptor: { name: 'geolocation' }) => Promise<{ state: string }>;
	};
}

const BROWSERS = 'Chrome, Edge, Opera, Brave or Samsung Internet on Android or desktop';

/**
 * Web Bluetooth has no site-wide grant: the browser shows its device chooser on every
 * Connect. So the honest states are unsupported, no adapter, or asked each time.
 */
async function bluetooth(probe: PermissionProbe): Promise<PermissionRow> {
	const row = { id: 'bluetooth', label: 'Bluetooth' } as const;
	if (!probe.bluetooth)
		return {
			...row,
			state: 'unsupported',
			value: 'Not available in this browser',
			detail: `This browser cannot reach Bluetooth trainers or sensors. Use ${BROWSERS}. The simulator works here.`
		};
	const available = await probe.bluetooth.getAvailability?.().catch(() => true);
	if (available === false)
		return {
			...row,
			state: 'off',
			value: 'No Bluetooth adapter found',
			detail:
				'Turn Bluetooth on or plug in an adapter, then press Connect. The simulator still works.'
		};
	return {
		...row,
		state: 'ask',
		value: 'Asked each time you connect',
		detail:
			'When you press Connect, the browser lists nearby devices and you pick one. Readings stay on this device.'
	};
}

/** Location has a site-wide state the Permissions API reports without asking the user. */
async function location(probe: PermissionProbe): Promise<PermissionRow> {
	const row = { id: 'location', label: 'Location' } as const;
	if (!probe.geolocation)
		return {
			...row,
			state: 'unsupported',
			value: 'Not available in this browser',
			detail: 'Outdoor rides cannot record a track here. Indoor rides still work.'
		};
	const state = await probe.permissions
		?.query({ name: 'geolocation' })
		.then((status) => status.state)
		.catch(() => undefined);
	if (state === 'granted')
		return {
			...row,
			state: 'granted',
			value: 'Allowed',
			detail:
				'Used only during an outdoor ride or when Routes finds your position, and stored on this device only.'
		};
	if (state === 'denied')
		return {
			...row,
			state: 'denied',
			value: 'Blocked for this site',
			detail:
				'Allow location in the browser’s site settings to record outdoor tracks. Indoor rides still work.'
		};
	if (state === 'prompt')
		return {
			...row,
			state: 'ask',
			value: 'Not asked yet',
			detail: 'The browser asks the first time an outdoor ride or Routes needs your position.'
		};
	return {
		...row,
		state: 'unknown',
		value: 'Not reported by this browser',
		detail: 'The browser asks the first time an outdoor ride or Routes needs your position.'
	};
}

/**
 * Read Bluetooth and location state for Settings. Pure reads only: requesting either
 * permission belongs to the screen that needs it (DESIGN.md rule 5), never to Settings.
 */
export async function readPermissions(probe: PermissionProbe): Promise<PermissionRow[]> {
	return Promise.all([bluetooth(probe), location(probe)]);
}
