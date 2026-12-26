// SPDX-License-Identifier: Apache-2.0
/**
 * @file Small helpers to read XML, the language GPX and TCX files are written in.
 */

import type { Element } from '@xmldom/xmldom';

/** Direct child elements by local name, independent of the source XML namespace. */
export function xmlChildren(element: Element, name: string): Element[] {
	return Array.from(element.childNodes).filter(
		(node): node is Element => node.nodeType === 1 && 'tagName' in node && node.localName === name
	);
}

/** Read the trimmed text of the first matching direct child. */
export function xmlText(element: Element, name: string): string | null {
	return xmlChildren(element, name)[0]?.textContent?.trim() || null;
}

/** Parse a finite decimal value without accepting partial numbers or Infinity. */
export function xmlNumber(value: string | null): number | null {
	if (
		value === null ||
		!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(value.trim()) ||
		!Number.isFinite(Number(value))
	)
		return null;
	return Number(value);
}

/** Parse a valid ISO-8601 timestamp with an explicit UTC offset. */
export function xmlTime(value: string | null): number | null {
	if (value === null) return null;
	if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)) return null;
	const at = Date.parse(value);
	const day = Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
	return Number.isFinite(at) &&
		Number.isFinite(day) &&
		new Date(day).toISOString().slice(0, 10) === value.slice(0, 10)
		? at
		: null;
}
