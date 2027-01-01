// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lets Android's own backup take the training data along, only when the athlete asks for it.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import { phoneBackupLimit, type PhoneBackupStatus, type RestoreReceipt } from '../../domain/model';
import type { Clock, PhoneCopyStore } from '../../domain/ports';

/** How old the copy may be before it is made again: Android looks about once a day. */
const FRESH_MS = 20 * 3_600_000;

/** What the actions below need. */
interface Parts {
	/** The athlete's choice, and the file in the folder that Android may copy. */
	copy: PhoneCopyStore;
	/** Tells the time. */
	clock: Clock;
	/** Whether a ride is going on; the phone then has better things to do. */
	riding: () => boolean;
	/** Restores the file after the typed word. */
	importCopy: (confirmation: string) => Promise<Result<RestoreReceipt>>;
}

/**
 * The file exists only while the choice is on, so nothing leaves the phone before. A file without
 * the choice came along from another phone: it is offered, and never overwritten.
 */
export function KeepPhoneBackup({ copy, clock, riding, importCopy }: Parts) {
	/** The copy being made, so two callers never write at once. */
	let writing: Promise<Result<void>> | undefined;
	/** Whether the athlete switched it off while the copy was being made. */
	let cancelled = false;
	/** Make the file, and stop when a ride starts or the choice goes off. */
	const write = () => {
		cancelled &&= writing !== undefined;
		return (writing ??= copy
			.write(clock.now(), () => riding() || cancelled)
			.finally(() => (writing = undefined)));
	};

	/** What Settings shows. */
	async function status(): Promise<Result<PhoneBackupStatus>> {
		const now = await copy.info();
		if (!now.ok) return now;
		const { on, file } = now.value;
		const tooLarge = (file?.bytes ?? 0) > phoneBackupLimit;
		return ok({ state: on ? 'on' : file ? 'found' : 'off', copy: file, tooLarge });
	}

	return {
		status,
		/** Say yes and make the first copy; when that fails, the choice is off again. */
		async turnOn(): Promise<Result<void>> {
			if (riding()) return err('Finish the ride first.');
			const now = await status();
			if (!now.ok) return now;
			if (now.value.state === 'found')
				return err('Restore or delete the copy on this phone first.');
			const chosen = await copy.choose(true);
			if (!chosen.ok) return chosen;
			const made = await write();
			if (made.ok) return made;
			await copy.remove();
			return made;
		},
		/** Say no and take the file away; also deletes a copy that came from another phone. */
		async turnOff(): Promise<Result<void>> {
			cancelled = true;
			// A copy that is being made stops before it is put in place.
			await writing;
			return copy.remove();
		},
		/** Make the copy again when it is a day old; does nothing without the choice or in a ride. */
		async refresh(): Promise<Result<void>> {
			if (riding()) return ok(undefined);
			const now = await copy.info();
			if (!now.ok) return now;
			const { on, file } = now.value;
			if (!on) return ok(undefined);
			const age = file ? clock.now() - file.at : Infinity;
			if (age >= 0 && age < FRESH_MS) return ok(undefined);
			const made = await write();
			// Stopped for a ride or because the choice went off: the next start tries again.
			return !made.ok && (riding() || cancelled) ? ok(undefined) : made;
		},
		/** Restore the copy from another phone; it is then kept up to date here. */
		async restore(confirmation: string): Promise<Result<RestoreReceipt>> {
			const restored = await importCopy(confirmation);
			if (!restored.ok) return restored;
			// Without this the copy stays as it is, and Settings keeps offering it.
			await copy.choose(true);
			return restored;
		}
	};
}
/** The actions around Android's own backup. */
export type PhoneBackup = ReturnType<typeof KeepPhoneBackup>;
