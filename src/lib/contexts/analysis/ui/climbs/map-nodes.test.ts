// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { markerDot, tooltipText } from './map-nodes';

it('shows a climb name with markup as literal text', () => {
	const label = tooltipText('<img src=x onerror=alert(1)> · HC');
	expect(label.textContent).toBe('<img src=x onerror=alert(1)> · HC');
	expect(label.querySelector('img')).toBeNull();
});

it('colours the marker through the style object, not an inline style string', () => {
	const dot = markerDot('rgb(10, 20, 30)');
	expect(dot.style.background).toContain('rgb(10, 20, 30)');
	expect(dot.getAttribute('aria-hidden')).toBe('true');
	// A value that is not a colour is ignored, never parsed as further declarations.
	expect(markerDot('red; position: fixed').style.position).toBe('');
});
