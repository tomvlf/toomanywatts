// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeSheetOnBack } from './back';

/** A dialog that stands open; jsdom has no showModal. */
function sheet(attributes = '') {
	document.body.insertAdjacentHTML('beforeend', `<dialog open ${attributes}></dialog>`);
	const dialog = document.body.lastElementChild as HTMLDialogElement;
	dialog.close = vi.fn(() => dialog.removeAttribute('open'));
	return dialog;
}
const back = () => ({ type: 'popstate' as const, delta: -1, cancel: vi.fn() });

describe('Back with an open sheet', () => {
	afterEach(() => document.body.replaceChildren());

	it('closes the last sheet and keeps the page', () => {
		const [first, last] = [sheet(), sheet()];
		const navigation = back();
		expect(closeSheetOnBack(navigation)).toBe(true);
		expect(navigation.cancel).toHaveBeenCalledOnce();
		expect(last.open).toBe(false);
		expect(first.open).toBe(true);
	});

	it('leaves closing to a sheet that handles cancel itself', () => {
		const dialog = sheet();
		dialog.addEventListener('cancel', (event) => event.preventDefault());
		expect(closeSheetOnBack(back())).toBe(true);
		expect(dialog.close).not.toHaveBeenCalled();
	});

	it('lets the page go without a sheet, on a link, on Forward and for a sheet in the address', () => {
		expect(closeSheetOnBack(back())).toBe(false);
		sheet('data-in-address');
		expect(closeSheetOnBack(back())).toBe(false);
		sheet();
		expect(closeSheetOnBack({ ...back(), type: 'link' })).toBe(false);
		expect(closeSheetOnBack({ ...back(), delta: 1 })).toBe(false);
	});
});
