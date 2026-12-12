import { err } from '$lib/shared-kernel/types';
export const parseZwo = (_xml: string) => err('ZWO import is not available yet.');
export const parseGpx = (_xml: string) => err('GPX import is not available yet.');
export const parseFit = (_input: ReadableStream<Uint8Array>) =>
	err('FIT import is not available yet.');
export const encodeFit = (_records: AsyncIterable<unknown>) =>
	err('FIT export is not available yet.');
export const readZip = (_input: ReadableStream<Uint8Array>) =>
	err('ZIP import is not available yet.');
export const writeZip = (_entries: AsyncIterable<unknown>) =>
	err('ZIP export is not available yet.');
