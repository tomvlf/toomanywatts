import type { ID, Result } from './types';
export type Request<T> = { id: ID; payload: T };
export type Response<T> = { id: ID; result: Result<T> };
