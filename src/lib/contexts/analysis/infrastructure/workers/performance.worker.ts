import { computePerformance } from '../../domain/performance/compute';
import type { PerformanceInput } from '../../domain/model';

self.onmessage = ({ data }: MessageEvent<PerformanceInput>) =>
	self.postMessage(computePerformance(data));
