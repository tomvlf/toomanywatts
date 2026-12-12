export const reading = (value: number | null, unit: string) =>
	value === null ? '--' : `${value} ${unit}`;
