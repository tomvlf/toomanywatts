import type { ClockPort, ID, Result } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type {
	Connection,
	DeviceCapabilities,
	DeviceInfo,
	DeviceKind,
	Protocol,
	SavedDevice,
	SensorSample
} from './model';
export type { ClockPort } from '$lib/shared-kernel/types';
export type {
	Connection,
	ControlMode,
	DeviceCapabilities,
	DeviceInfo,
	Protocol,
	SensorSample
} from './model';

/** A clock that can also wake the reconnector and the simulator later. */
export interface DeviceClock extends ClockPort {
	after(ms: number, run: () => void): () => void;
}
export type ScanFilter = Readonly<{ kind?: DeviceKind; namePrefix?: string }>;
/** One live connection per gateway instance; every protocol implements this same port. */
export interface DeviceGateway {
	readonly protocol: Protocol;
	/** Yields what the user picked in the browser prompt; never connects silently. */
	scan(filter?: ScanFilter): AsyncIterable<DeviceInfo>;
	connect(deviceId: ID): Promise<Result<Connection>>;
	disconnect(): Promise<void>;
	onSample(listener: (sample: SensorSample) => void): () => void;
	/** Fires when the link drops without a user disconnect. */
	onDisconnect(listener: (reason: string) => void): () => void;
	setErgTarget(watts: number): Promise<Result<void>>;
	setResistance(level: number): Promise<Result<void>>;
	setSlope(grade: number): Promise<Result<void>>;
	setSpeedTarget(kmh: number): Promise<Result<void>>;
	setIncline(percent: number): Promise<Result<void>>;
	capabilitiesFor(sport: SportId): DeviceCapabilities;
	getCapabilities(): DeviceCapabilities;
}
export type GatewayLookup = (protocol: Protocol) => DeviceGateway | undefined;
export interface DeviceRegistry {
	list(): Promise<SavedDevice[]>;
	save(device: SavedDevice): Promise<void>;
	forget(id: ID): Promise<void>;
}

export function manualClock(start = 0): DeviceClock & { advance(ms: number): Promise<void> } {
	let time = start;
	let timers: { at: number; run: () => void }[] = [];
	return {
		now: () => time,
		after(ms, run) {
			const timer = { at: time + ms, run };
			timers.push(timer);
			return () => {
				timers = timers.filter((item) => item !== timer);
			};
		},
		async advance(ms) {
			const end = time + ms;
			for (;;) {
				const next = timers.filter((item) => item.at <= end).sort((a, b) => a.at - b.at)[0];
				if (!next) break;
				timers = timers.filter((item) => item !== next);
				time = next.at;
				next.run();
				await flush();
			}
			time = end;
			await flush();
		}
	};
}
const flush = async () => {
	for (let i = 0; i < 10; i++) await Promise.resolve();
};

export function memoryRegistry(initial: readonly SavedDevice[] = []): DeviceRegistry {
	let items = [...initial];
	return {
		async list() {
			return [...items];
		},
		async save(device) {
			items = [...items.filter((item) => item.id !== device.id), device];
		},
		async forget(id) {
			items = items.filter((item) => item.id !== id);
		}
	};
}
export { SimulatedTrainerGateway, ramp, type RideScript, type RunScript } from './simulator';
