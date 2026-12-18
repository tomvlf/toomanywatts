// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { afterRefusal, anyPickerReason, pickerCancelled, pickerReason } from './permission-copy';

describe('pickerReason', () => {
	it('names the Bluetooth device kind and says readings stay local', () => {
		const reason = pickerReason('hrs');
		expect(reason).toContain('Bluetooth');
		expect(reason).toContain('heart rate straps');
		expect(reason).toContain('stay on this device');
	});
	it('says the simulator needs no prompt and is saved as simulated', () => {
		expect(pickerReason('simulator')).toMatch(/no browser prompt.*simulated/);
	});
	it('stays generic for a non-Bluetooth protocol', () => {
		expect(pickerReason('ant-fec')).not.toContain('Bluetooth');
		expect(pickerReason('ant-fec')).toContain('Nothing connects unless you pick it');
	});
});

describe('afterRefusal', () => {
	it('offers a retry and what still works after a cancelled picker', () => {
		for (const error of [
			'User cancelled the requestDevice() chooser.',
			'NotFoundError',
			'No device was selected.'
		])
			expect(afterRefusal(error)).toMatch(/try again.*simulator.*without sensors/);
	});
	it('points to site settings when the browser blocks access', () => {
		expect(afterRefusal('NotAllowedError')).toContain('site settings');
		expect(afterRefusal('SecurityError: Origin is not allowed')).toContain('site settings');
	});
	it('names the supported browsers when Bluetooth is unavailable', () => {
		expect(
			afterRefusal(
				'Web Bluetooth is unavailable. Use Chrome, Edge, Opera, Brave or Samsung Internet over HTTPS.'
			)
		).toContain('simulator and riding without sensors still work');
		expect(afterRefusal('ftms is not available in this browser.')).toContain('Chrome');
	});
	it('adds nothing when the error already explains itself', () => {
		expect(afterRefusal('Connecting timed out.')).toBeNull();
	});
});

it('keeps the Connect a device reason to one short line that says readings stay local', () => {
	expect(anyPickerReason()).toBe('Lists nearby Bluetooth devices. Readings stay on this device.');
});

it('treats a closed picker as a choice, not a failure', () => {
	expect(pickerCancelled('User cancelled the requestDevice() chooser.')).toBe(true);
	expect(pickerCancelled('NotAllowedError')).toBe(false);
});

it('states Bluetooth limitations before a connect attempt in unsupported browsers', () => {
	expect(anyPickerReason(false)).toMatch(
		/cannot reach Bluetooth devices.*simulator and riding without sensors still work/
	);
	expect(pickerReason('hrs', false)).toMatch(/cannot reach Bluetooth devices.*simulator/);
	expect(pickerReason('simulator', false)).toMatch(/No hardware and no browser prompt/);
});
