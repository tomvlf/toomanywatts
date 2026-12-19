// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { tooltipText } from './map-nodes';

it('shows a climb name with markup as literal text', () => {
	const label = tooltipText('<img src=x onerror=alert(1)> · HC');
	expect(label.textContent).toBe('<img src=x onerror=alert(1)> · HC');
	expect(label.querySelector('img')).toBeNull();
});
