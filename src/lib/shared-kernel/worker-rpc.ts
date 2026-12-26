// SPDX-License-Identifier: Apache-2.0
/**
 * @file The envelope of messages to and from workers. A worker does heavy work beside the page, so the
 * screen never freezes.
 */

import type { ID, Result } from './types';
/** Correlate replies by request ID when several computations share a worker. */
export type Request<T> = { id: ID; payload: T };
/** The reply to one Request, with the same ID. */
export type Response<T> = { id: ID; result: Result<T> };
