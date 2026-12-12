import { tracker, type TrackRequest } from '../../domain/tracking';
const processBatch = tracker();
self.onmessage = ({ data }: MessageEvent<TrackRequest>) => self.postMessage(processBatch(data));
