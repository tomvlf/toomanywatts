// SPDX-License-Identifier: Apache-2.0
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
import type { TrackBatch } from './contexts/outdoor/application/dto';
import { encodeTrack } from './contexts/outdoor/infrastructure/acl/polyline';
import type { RideSession } from './contexts/riding/application/dto';
import { StartSession } from './contexts/riding/application/use-cases/StartSession';
import { SaveSession } from './contexts/riding/application/use-cases/SaveSession';
import { rideSessionRepository } from './contexts/persistence/infrastructure/repositories/ride-session.idb';
import { locationGateway } from './contexts/devices/infrastructure/gateways/location';
import { SimulatedTrainerGateway } from './contexts/devices/domain/ports';
import { browserClock } from './contexts/devices/infrastructure/gateways/clock';

// Keep mutable capture state internal. The UI only gets snapshots and the Cockpit commands.
type Active = Extract<ReturnType<typeof StartSession>, { ok: true }>['value'];
type Compute = (input: PerformanceInput) => Promise<Result<Performance>>;
/** Run end-of-session analysis off the UI thread. Tests can inject the same pure computation. */
const analyze: Compute = (input) =>
	new Promise((resolve) => {
		const worker = new Worker(
			new URL('./contexts/analysis/infrastructure/workers/performance.worker.ts', import.meta.url),
			{ type: 'module' }
		);
		/** Both a response and a worker transport failure end this worker's lifetime. */
		const finish = (result: Result<Performance>) => {
			worker.terminate();
			resolve(result);
		};
		worker.onmessage = ({ data }: MessageEvent<Result<Performance>>) => finish(data);
		worker.onerror = worker.onmessageerror = () => finish(err('The performance worker failed.'));
		worker.postMessage(input);
	});

/**
 * Turn stopped capture buffers into an activity the detail page can open by recording ID.
 * Compute first: if analysis fails, no session is committed and the caller can retry.
 */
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
		const { tss, loadMethod, zoneMinutes } = result.value;
		// Store the calibration and actual load method together so later settings do not
		// silently change the meaning of this result. Paused or missed ticks add no time.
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
			// Without FTP and measured power the zones are unknown, not zero minutes.
			zoneMinutesTotal: zoneMinutes?.total ?? null,
			z1z2Minutes: zoneMinutes?.z1z2 ?? null,
			z4plusMinutes: zoneMinutes?.z4plus ?? null,
			z5plusMinutes: zoneMinutes?.z5plus ?? null,
			performance: result.value
		};
		const track = session.trackId
			? {
					id: session.trackId,
					sport: session.sport,
					startedAt: started,
					status: 'saved' as const,
					segments: [{ points }]
				}
			: undefined;
		// Stage all three records in one repository transaction. Coaching reads the
		// recording as soon as SaveSession publishes, so separate writes could race.
		const saved = await SaveSession(
			rideSessionRepository({ recording, track: track && encodeTrack(track) }),
			bus,
			registry
		)(session);
		return saved.ok ? ok(recording.id) : saved;
	} catch (error) {
		return err(`Cannot finish activity: ${String(error)}`);
	}
}

/** A tick can update the pause indicator or fix count without adding a measured second. */
export type LiveReading = { sample?: Observation; seconds: number; paused: boolean; fixes: number };
export type Cockpit = {
	/** Release device listeners, GPS and timers without committing any measurements. */
	stop(): void;
	/** Stop capture and return the recording ID. On failure the caller can retry the same buffers. */
	save(): Promise<Result<string>>;
	/** Ask for a device target; success does not imply that the athlete reached it. */
	control(mode: IndoorControl, value: number): Promise<Result<void>>;
};
/**
 * Own one cockpit run from explicit start to save or discard. Riding decides what to
 * record; this adapter connects its clock, devices and optional GPS to browser resources.
 * Startup failures return immediately; later stream failures go to the page via report.
 */
export async function beginActivity(
	sport: string,
	mode: RideSession['mode'],
	simulate: boolean,
	thresholds: Thresholds,
	update: (value: LiveReading) => void,
	report: (message: string) => void,
	plannedSession?: Required<Pick<RideSession, 'planId' | 'plannedSessionId'>>
): Promise<Result<Cockpit>> {
	if (plannedSession && simulate)
		return err('A simulated session cannot complete a planned session.');
	const cleanup: (() => void)[] = [];
	/** Drain subscriptions once, including resources acquired before a partial startup failure. */
	const stop = () => {
		for (const dispose of cleanup.splice(0)) dispose();
	};
	try {
		// Install the save/review subscribers even if the cockpit was the first route opened.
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
				...plannedSession,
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
				// Never blend a simulator left open in Settings with real sensor data.
				// Outdoor sessions accept independent sensors, not trainer telemetry.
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
			worker.onmessage = ({ data }: MessageEvent<Result<TrackBatch>>) => {
				if (data.ok) active.points.push(...data.value.points);
				else report(data.error);
			};
			worker.onerror = () => report('The GPS worker failed. Stop and retry.');
			// Apply fresh sensor speed before the worker evaluates auto-pause. Otherwise
			// the cockpit and the track could disagree about whether the athlete is moving.
			const startedWatch = locationGateway.start((fix) => {
				if (!fix.ok) report(fix.error);
				else worker.postMessage({ sport, fixes: [active.withSensorSpeed(fix.value)] });
			});
			if (!startedWatch.ok) {
				stop();
				return startedWatch;
			}
			cleanup.push(() => locationGateway.stop());
		}
		const timer = new Worker(
			new URL('./contexts/riding/infrastructure/workers/timer.worker.ts', import.meta.url),
			{ type: 'module' }
		);
		cleanup.push(() => timer.terminate());
		timer.onerror = () => report('Timer unavailable. Stop and retry.');
		// A worker tick is a wake-up, not proof a second was measured. Riding consults the clock.
		timer.onmessage = () => {
			const sample = active.tick();
			update({
				sample,
				seconds: active.samples.length,
				paused: !sample && !!active.points.at(-1)?.paused,
				fixes: active.points.length
			});
		};
		// Translate descriptor control names into the gateway API only at the device boundary.
		const commands = {
			erg: 'setErgTarget',
			resistance: 'setResistance',
			slope: 'setSlope',
			speed: 'setSpeedTarget',
			incline: 'setIncline'
		} as const;
		return ok({
			stop,
			/** Freeze capture before analysis so the saved track and observations cannot drift. */
			save: () => {
				stop();
				return saveRecorded(active, thresholds, SPORTS, analyze, simulate);
			},
			/** Check session eligibility before dispatching to a simulator or a capable live device. */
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
