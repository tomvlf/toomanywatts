export type ID = string;
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const err = (error: string): Result<never> => ({ ok: false, error });
export interface ClockPort {
	now(): number;
}
export const fixedClock = (time: number): ClockPort => ({ now: () => time });
export interface Reader<T> {
	list(): Promise<T[]>;
	get(id: ID): Promise<T | undefined>;
}
export function memoryReader<T extends { id: ID }>(items: readonly T[]): Reader<T> {
	return {
		async list() {
			return [...items];
		},
		async get(id) {
			return items.find((item) => item.id === id);
		}
	};
}
