// SPDX-License-Identifier: Apache-2.0
/**
 * @file A clock that keeps ticking once a second, also when the browser slows down the page.
 */

export {};
// Wake the recorder without running a UI interval. The session clock, not tick count,
// determines elapsed time; terminating this worker stops the session's wake-ups.
setInterval(() => self.postMessage('tick'), 1000);
