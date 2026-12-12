// SPDX-License-Identifier: Apache-2.0
import { computePerformance } from '../../domain/performance/compute';
import type { PerformanceInput } from '../../domain/model';

/** Analyze one stopped session off the UI thread. The caller owns persistence and teardown. */
self.onmessage = ({ data }: MessageEvent<PerformanceInput>) =>
	self.postMessage(computePerformance(data));
