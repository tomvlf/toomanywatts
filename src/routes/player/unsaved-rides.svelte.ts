// SPDX-License-Identifier: Apache-2.0
import type { InterruptedRide } from '$lib/activity';
import { getSport, sportId, sportName } from '$lib/shared-kernel/sports';
import { messages } from '$lib/contexts/riding/ui/messages';
import type { RideSession } from '$lib/contexts/riding/ui/ride-session.svelte';

/** Rides a closed or killed tab left unsaved; offered on the start form until saved or discarded. */
export class UnsavedRides {
	/** The rides that were not saved. */
	rides = $state.raw<InterruptedRide[]>([]);
	/** Each ride as the start form lists it. */
	listed = $derived(
		this.rides.map((ride) => {
			const known = getSport(sportId(ride.session.sport));
			return {
				id: ride.session.id,
				label: known.ok ? sportName(known.value.id, known.value.label) : String(ride.session.sport),
				started: ride.started,
				seconds: ride.samples.length,
				simulated: ride.simulated
			};
		})
	);

	/** The ride page, which shows messages. */
	#session: RideSession;
	/** Opens a saved ride. */
	#open: (recordingId: string, sport: string) => Promise<void>;

	constructor(session: RideSession, open: (recordingId: string, sport: string) => Promise<void>) {
		this.#session = session;
		this.#open = open;
	}

	/** Look for unsaved rides; the page does this once, when it opens. */
	load() {
		const session = this.#session;
		void import('$lib/activity')
			.then((capture) => capture.interruptedRides())
			.then((found) => {
				if (session.disposed) return;
				if (found.ok) this.rides = found.value;
				else session.error = found.error;
			})
			.catch((cause: unknown) => {
				if (!session.disposed)
					session.error = messages().cannot_look_unsaved(String(cause));
			});
	}

	/** Save a recovered ride and open it, as a finished ride opens after its save. */
	async save(id: string) {
		const session = this.#session;
		const ride = this.rides.find((item) => item.session.id === id);
		if (!ride || session.busy) return;
		session.busy = true;
		session.error = session.status = '';
		try {
			const { saveInterruptedRide } = await import('$lib/activity');
			const saved = await saveInterruptedRide(ride);
			if (!saved.ok) session.error = saved.error;
			else if (!session.disposed) await this.#open(saved.value, sportId(ride.session.sport));
		} catch (reason) {
			session.error = messages().cannot_save_unsaved(String(reason));
		} finally {
			session.busy = false;
		}
	}

	/** Drop a recovered ride the rider confirmed discarding. */
	async discard(id: string) {
		const session = this.#session;
		if (session.busy) return;
		session.busy = true;
		session.error = session.status = '';
		try {
			const { discardInterruptedRide } = await import('$lib/activity');
			const dropped = await discardInterruptedRide(id);
			if (!dropped.ok) session.error = dropped.error;
			else this.rides = this.rides.filter((ride) => ride.session.id !== id);
		} catch (reason) {
			session.error = messages().cannot_discard_unsaved(String(reason));
		} finally {
			session.busy = false;
		}
	}
}
