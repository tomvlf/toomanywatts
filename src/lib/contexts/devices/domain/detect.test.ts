// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { detectProtocol, type DetectionCandidate } from './detect';

const sig = (alias: number) => `0000${alias.toString(16)}-0000-1000-8000-00805f9b34fb`;
const FEC = '6e40fec1-b5a3-f393-e0a9-e50e24dcca9e';
const candidates: DetectionCandidate[] = [
	{ protocol: 'hrs', kind: 'hr', services: [sig(0x180d)] },
	{ protocol: 'cscs', kind: 'csc', services: [sig(0x1816)] },
	{ protocol: 'cps', kind: 'cps', services: [sig(0x1818)] },
	{ protocol: 'rscs', kind: 'footpod', services: [sig(0x1814)] },
	{ protocol: 'fec-ble', kind: 'trainer', services: [FEC] },
	{ protocol: 'ftms', kind: 'trainer', services: [sig(0x1826)] }
];
const detect = (...services: string[]) => detectProtocol(services, candidates);

describe('detectProtocol', () => {
	it('prefers a trainer protocol, FTMS before FE-C, and keeps one connection for a trainer with power', () => {
		expect(detect(sig(0x1818), FEC, sig(0x1826), sig(0x180d))).toEqual({
			ok: true,
			value: { protocol: 'ftms', kind: 'trainer' }
		});
		expect(detect(sig(0x1818), FEC.toUpperCase())).toEqual({
			ok: true,
			value: { protocol: 'fec-ble', kind: 'trainer' }
		});
	});

	it('picks power before speed/cadence, then heart rate and footpod', () => {
		expect(detect(sig(0x1816), sig(0x1818)).ok && detect(sig(0x1816), sig(0x1818))).toMatchObject({
			value: { protocol: 'cps' }
		});
		expect(detect(sig(0x1816))).toMatchObject({ value: { protocol: 'cscs', kind: 'csc' } });
		expect(detect(sig(0x180d), sig(0x1814))).toMatchObject({ value: { protocol: 'hrs' } });
		expect(detect(sig(0x1814))).toMatchObject({ value: { protocol: 'rscs', kind: 'footpod' } });
	});

	it('reports a device without a supported service in plain words', () => {
		const result = detect(sig(0x180f));
		expect(result.ok).toBe(false);
		expect(!result.ok && result.error).toMatch(/no service Too Many Watts can use/);
	});

	it('ignores protocols that have no candidate in this browser', () => {
		const withoutFtms = candidates.filter((c) => c.protocol !== 'ftms');
		expect(detectProtocol([sig(0x1826), sig(0x1818)], withoutFtms)).toMatchObject({
			value: { protocol: 'cps' }
		});
	});
});
