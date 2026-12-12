import { application, bus, devices } from './composition';
import { err, ok, type Result } from './shared-kernel/types';
import { SPORTS, type SportRegistry, type IndoorControl } from './shared-kernel/sports';
import type {
	Observation,
	Performance,
	PerformanceInput,
	Recording,
	Thresholds
} from './contexts/analysis/application/dto';
import type { TrackPoint } from './contexts/outdoor/application/dto';
import type { RideSession } from './contexts/riding/application/dto';
import { StartSession } from './contexts/riding/application/use-cases/StartSession';
import { SaveSession } from './contexts/riding/application/use-cases/SaveSession';
import { rideSessionRepository } from './contexts/persistence/infrastructure/repositories/ride-session.idb';
import { locationStream } from './contexts/devices/infrastructure/gateways/location';
import { SimulatedTrainerGateway } from './contexts/devices/domain/ports';
import { browserClock } from './contexts/devices/infrastructure/gateways/clock';

type Active = Extract<ReturnType<typeof StartSession>, { ok: true }>['value'];
type Compute = (input: PerformanceInput) => Promise<Result<Performance>>;
const analyze: Compute = (input) =>
	new Promise((resolve) => {
		const worker = new Worker(
			new URL('./contexts/analysis/infrastructure/workers/performance.worker.ts', import.meta.url),
			{ type: 'module' }
		);
		const finish = (result: Result<Performance>) => {
			worker.terminate();
			resolve(result);
		};
		worker.onmessage = ({ data }: MessageEvent<Result<Performance>>) => finish(data);
		worker.onerror = worker.onmessageerror = () => finish(err('The performance worker failed.'));
		worker.postMessage(input);
	});

export async function saveRecorded(
	active: Active,
	thresholds: Thresholds,
	registry: SportRegistry = SPORTS,
	compute: Compute = analyze,
	simulated = false
) {
	const { session, started, samples, points } = active;
	if (!samples.length) return err('Wait for a recorded second before saving.');
	if (session.trackId && !points.length)
		return err('No GPS fixes recorded. Check location permission.');
	try {
		const result = await compute({ sport: session.sport, registry, samples, thresholds });
		if (!result.ok) return result;
		const { tss, loadMethod } = result.value;
		const recording: Recording = {
			id: session.recordingId,
			sport: session.sport,
			recordedAt: started,
			simulated,
			...(session.trackId && { trackId: session.trackId }),
			...(session.plannedSessionId && { plannedSessionId: session.plannedSessionId }),
			durationMinutes: samples.length / 60,
			samples,
			thresholds,
			tss,
			loadMethod,
			performance: result.value
		};
		const track = session.trackId
			? { id: session.trackId, sport: session.sport, points }
			: undefined;
		const saved = await SaveSession(
			rideSessionRepository({ recording, track }),
			bus,
			registry
		)(session);
		return saved.ok ? ok(recording.id) : saved;
	} catch (error) {
		return err(`Cannot finish activity: ${String(error)}`);
	}
}

export type LiveReading = { sample?: Observation; seconds: number; paused: boolean; fixes: number };
export type Cockpit = {
	stop(): void;
	save(): Promise<Result<string>>;
	control(mode: IndoorControl, value: number): Promise<Result<void>>;
};
export async function beginActivity(
	sport: string,
	mode: RideSession['mode'],
	simulate: boolean,
	thresholds: Thresholds,
	update: (value: LiveReading) => void,
	report: (message: string) => void
): Promise<Result<Cockpit>> {
	const cleanup: (() => void)[] = [];
	const stop = () => {
		for (const dispose of cleanup.splice(0)) dispose();
	};
	try {
		await application();
		const hardware = await devices();
		const simulator = simulate
			? SimulatedTrainerGateway({ clock: browserClock, sport })
			: undefined;
		const outdoor = mode === 'outdoor';
		const session = StartSession(
			{
				id: crypto.randomUUID(),
				recordingId: crypto.randomUUID(),
				sport,
				mode,
				...(outdoor && { trackId: crypto.randomUUID() })
			},
			browserClock
		);
		if (!session.ok) return session;
		const active = session.value;
		if (simulator) {
			const connected = await simulator.connect('simulator');
			if (!connected.ok) return connected;
			cleanup.push(simulator.onSample(active.receive), () => void simulator.disconnect());
		} else {
			cleanup.push(
				bus.on('SensorSample', ({ sample, protocol }) => {
					if (protocol === 'simulator') return;
					if (outdoor && !['rscs', 'cscs', 'cps', 'hrs'].includes(protocol)) return;
					active.receive(sample);
				})
			);
		}
		if (outdoor) {
			const worker = new Worker(
				new URL('./contexts/outdoor/infrastructure/workers/track.worker.ts', import.meta.url),
				{ type: 'module' }
			);
			cleanup.push(() => worker.terminate());
			worker.onmessage = ({ data }: MessageEvent<Result<TrackPoint[]>>) => {
				if (data.ok) active.points.push(...data.value);
				else report(data.error);
			};
			worker.onerror = () => report('The GPS worker failed. Stop and retry.');
			const watched = locationStream.watch((fix) => {
				if (!fix.ok) report(fix.error);
				else worker.postMessage({ sport, fixes: [active.withSensorSpeed(fix.value)] });
			});
			if (!watched.ok) {
				stop();
				return watched;
			}
			cleanup.push(watched.value);
		}
		const timer = new Worker(
			new URL('./contexts/riding/infrastructure/workers/timer.worker.ts', import.meta.url),
			{ type: 'module' }
		);
		cleanup.push(() => timer.terminate());
		timer.onerror = () => report('Timer unavailable. Stop and retry.');
		timer.onmessage = () => {
			const sample = active.tick();
			update({
				sample,
				seconds: active.samples.length,
				paused: !sample && !!active.points.at(-1)?.paused,
				fixes: active.points.length
			});
		};
		const commands = {
			erg: 'setErgTarget',
			resistance: 'setResistance',
			slope: 'setSlope',
			speed: 'setSpeedTarget',
			incline: 'setIncline'
		} as const;
		return ok({
			stop,
			save: () => {
				stop();
				return saveRecorded(active, thresholds, SPORTS, analyze, simulate);
			},
			control: (mode, value) =>
				active.control(mode, value, async (key, amount) => {
					if (simulator) return simulator[commands[key]](amount);
					const device = hardware.status
						.list()
						.find(
							(row) =>
								row.protocol !== 'simulator' && row.state === 'connected' && row.capabilities?.[key]
						);
					if (!device) return err('Connect a compatible device in Settings first.');
					return hardware.setMode(key, amount, device.protocol);
				})
		});
	} catch (error) {
		stop();
		return err(`Cannot start: ${String(error)}`);
	}
}
