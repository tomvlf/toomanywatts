// SPDX-License-Identifier: Apache-2.0

/**
 * The next step after location access fails on an outdoor start (DESIGN.md rule 5). The
 * browser's own words stay visible; this adds how to retry and what still works, so a
 * refusal is never a dead end. A refusal before the first fix ends the ride and returns to
 * the start form; during a ride it means access was revoked after fixes were recorded.
 */
export function gpsHelp(error: string, riding = false): string | null {
	if (/denied|NotAllowed|permission|blocked/i.test(error))
		return riding
			? 'Location was blocked during the ride, so the track stops here. Finish and save keeps what was recorded; allow location in the browser’s site settings before the next outdoor start.'
			: 'Location is blocked for this site, so no track can be recorded. Allow it in the browser’s site settings and start again, or set Location to Indoor to record without GPS.';
	if (/unavailable|timeout|timed out|position/i.test(error))
		return riding
			? 'No GPS position yet. Move to open sky and it will start recording, or discard this session and choose Indoor.'
			: 'No GPS position yet. Move to open sky and start again, or set Location to Indoor to record without GPS.';
	return null;
}
