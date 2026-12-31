// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { aiRequestDisclosure } from './disclosure';

describe('AI_REQUEST_DISCLOSURE', () => {
	// The default locale is English, so the disclosure reads in English here.
	const AI_REQUEST_DISCLOSURE = aiRequestDisclosure();

	it('names the one origin a request goes to and where the key stays', () => {
		// AGENTS.md rules 3 and 8: the disclosure must be truthful about what leaves the device.
		expect(AI_REQUEST_DISCLOSURE).toContain('api.mistral.ai');
		expect(AI_REQUEST_DISCLOSURE).toContain('stays in this browser');
		expect(AI_REQUEST_DISCLOSURE).toContain('never backed up');
	});

	it('says that a plan changes only with the button, and where chats stay', () => {
		expect(AI_REQUEST_DISCLOSURE).toContain('nothing is saved until you press the button');
		expect(AI_REQUEST_DISCLOSURE).toContain('Your chats stay on this device');
	});

	it('describes what a chat request contains and that writes are audited', () => {
		expect(AI_REQUEST_DISCLOSURE).toContain('your question');
		expect(AI_REQUEST_DISCLOSURE).toContain('one attached item');
		expect(AI_REQUEST_DISCLOSURE).toContain('audited tools');
	});

	it('states that no AI request runs during a ride', () => {
		expect(AI_REQUEST_DISCLOSURE).toContain('no AI request runs during a ride');
	});
});
