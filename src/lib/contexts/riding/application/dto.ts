export type { SessionSavedEvent } from '../domain/events';
export type { RideSession } from '../domain/model';
export type Telemetry = {
	at: number;
	power: number | null;
	speed: number | null;
	cadence: number | null;
	hr: number | null;
};
