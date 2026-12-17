// SPDX-License-Identifier: Apache-2.0
import { encodeFit } from '$lib/formats/fit';
import type { FitActivity } from '../../domain/upload';

/** Encode one activity off the main thread; the bytes go back transferred, not copied. */
self.onmessage = ({ data }: MessageEvent<FitActivity>) => {
	const encoded = encodeFit({ ...data, laps: [] });
	if (encoded.ok) self.postMessage(encoded, { transfer: [encoded.value.buffer] });
	else self.postMessage(encoded);
};
