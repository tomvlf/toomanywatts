// SPDX-License-Identifier: Apache-2.0
export {};
// Wake the recorder without running a UI interval. The session clock, not tick count,
// determines elapsed time; terminating this worker stops the session's wake-ups.
setInterval(() => self.postMessage('tick'), 1000);
