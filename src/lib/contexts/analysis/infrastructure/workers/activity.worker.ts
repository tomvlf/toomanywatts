// SPDX-License-Identifier: Apache-2.0
/**
 * @file Runs in the background and calculates for the page of one activity.
 */

import { activityHandler, type ActivityMessage } from '../../domain/activity-streams/protocol';

/** Hold one activity's samples and answer its page's requests off the UI thread. */
const handle = activityHandler();
self.onmessage = ({ data }: MessageEvent<ActivityMessage>) => {
	const reply = handle(data);
	if (reply) self.postMessage(reply);
};
