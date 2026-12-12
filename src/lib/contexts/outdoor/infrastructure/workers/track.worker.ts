// SPDX-License-Identifier: Apache-2.0
import { tracker, type TrackRequest } from '../../domain/tracking';
// Retain state across messages, not across sessions: the cockpit terminates this worker on stop.
const processBatch = tracker();
/** Reply with the enriched batch or its validation error, never the full growing track. */
self.onmessage = ({ data }: MessageEvent<TrackRequest>) => self.postMessage(processBatch(data));
