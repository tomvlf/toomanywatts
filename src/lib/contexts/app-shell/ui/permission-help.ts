// SPDX-License-Identifier: Apache-2.0

/**
 * The next step after location access fails on an outdoor start (DESIGN.md rule 5). The
 * browser's own words stay visible; this adds how to retry and what still works, so a
 * refusal never ends the session. The refusal can arrive after the ride has started, when
 * the Location choice is no longer on screen, so the advice names Discard first.
 */
export function gpsHelp(error: string, riding = false): string | null {
	const restart = riding
		? 'Discard this session, then allow location in the browser’s site settings and start again, or choose Indoor to record without GPS.'
		: 'Allow it in the browser’s site settings and start again, or set Location to Indoor to record without GPS.';
	if (/denied|NotAllowed|permission|blocked/i.test(error))
		return `Location is blocked for this site, so no track can be recorded. ${restart}`;
	if (/unavailable|timeout|timed out|position/i.test(error))
		return riding
			? 'No GPS position yet. Move to open sky and it will start recording, or discard this session and choose Indoor.'
			: 'No GPS position yet. Move to open sky and start again, or set Location to Indoor to record without GPS.';
	return null;
}
