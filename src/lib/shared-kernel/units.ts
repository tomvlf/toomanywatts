export const reading = (value: number | null, unit: string) =>
	value === null ? '--' : `${value} ${unit}`;

export function formatPace(secondsPerKm: number | null) {
	if (secondsPerKm === null || !Number.isFinite(secondsPerKm) || secondsPerKm <= 0) return '--';
	const seconds = Math.round(secondsPerKm);
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} min/km`;
}
