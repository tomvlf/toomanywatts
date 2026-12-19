// SPDX-License-Identifier: Apache-2.0
import type { ID, Result } from './types';
/** Correlate replies by request ID when several computations share a worker. */
export type Request<T> = { id: ID; payload: T };
/** The reply to one Request, with the same ID. */
export type Response<T> = { id: ID; result: Result<T> };
