<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import DevicePicker from '$lib/contexts/devices/ui/DevicePicker.svelte';
	import { application, bus, outdoor } from '$lib/composition';
	import type { ImportSource, ImportSummary } from '$lib/contexts/outdoor/application/dto';
	import type { Result } from '$lib/shared-kernel/types';
	import {
		createSnapshot,
		deleteSnapshot,
		eraseAllData,
		exportBackup,
		importBackup,
		listSnapshots,
		restoreSnapshot,
		storageQuota
	} from '$lib/contexts/persistence/module';
	import BackupSettings from '$lib/contexts/persistence/ui/BackupSettings.svelte';
	import EraseSettings from '$lib/contexts/persistence/ui/EraseSettings.svelte';
	import SnapshotsSettings from '$lib/contexts/persistence/ui/SnapshotsSettings.svelte';
	import StorageQuota from '$lib/contexts/persistence/ui/StorageQuota.svelte';
	import StravaImport from '$lib/contexts/app-shell/ui/StravaImport.svelte';
	import BasemapSettings from '$lib/contexts/app-shell/ui/BasemapSettings.svelte';
	import ColorSchemeSettings from '$lib/contexts/app-shell/ui/ColorSchemeSettings.svelte';
	import {
		basemap,
		chooseBasemap,
		chooseColorScheme,
		colorScheme
	} from '$lib/contexts/app-shell/module';
	import ThresholdHistory from '$lib/contexts/analysis/ui/ThresholdHistory.svelte';
	import AnalysisQueueStatus from '$lib/contexts/analysis/ui/AnalysisQueueStatus.svelte';
	import RecalculateAnalysis from '$lib/contexts/analysis/ui/RecalculateAnalysis.svelte';
	import ClimbsExport from '$lib/contexts/analysis/ui/ClimbsExport.svelte';
	import type {
		EstimatedPaceInput,
		ThresholdEntryInput
	} from '$lib/contexts/analysis/application/dto';
	import type { ID } from '$lib/shared-kernel/types';
	import AppStatus from '$lib/ui/settings/AppStatus.svelte';
	import DangerZone from '$lib/ui/settings/DangerZone.svelte';
	import PermissionStatus from '$lib/ui/settings/PermissionStatus.svelte';
	import SettingRow from '$lib/ui/settings/SettingRow.svelte';
	import SettingSection from '$lib/ui/settings/SettingSection.svelte';
	import SettingsNav from '$lib/ui/settings/SettingsNav.svelte';

	/** Jump-list order is page order: what the athlete sets most often comes first. */
	const sections = [
		{ id: 'athlete', title: 'Athlete' },
		{ id: 'devices', title: 'Devices' },
		{ id: 'ai', title: 'AI assistant' },
		{ id: 'activities', title: 'Activities' },
		{ id: 'recalculate', title: 'Recalculate' },
		{ id: 'data', title: 'Data & privacy' },
		{ id: 'app', title: 'App' },
		{ id: 'danger', title: 'Danger zone' }
	] as const;

	// A backup restore can replace snapshot metadata and thresholds. Remount both so old
	// selections and confirmations cannot carry over to the newly restored data.
	let restoreRevision = $state(0);

	/**
	 * Import one Strava archive or activity file. Composition is awaited first so the
	 * background analysis already listens for the import events and holds during it.
	 */
	async function importActivities(source: ImportSource): Promise<Result<ImportSummary>> {
		await application();
		return (await outdoor()).importStravaArchive({ source });
	}

	/** Thresholds are dated from Settings only; the cockpit's per-session values never edit them. */
	const thresholds = {
		today: new Date().toISOString().slice(0, 10),
		history: async (sport: string) => (await application()).readThresholdHistory(sport),
		record: async (input: ThresholdEntryInput) => (await application()).recordThresholdEntry(input),
		remove: async (id: ID) => (await application()).removeThresholdEntry(id),
		estimatePace: async (sport: string) => (await application()).readPaceEstimates(sport),
		recordPace: async (input: EstimatedPaceInput) =>
			(await application()).recordEstimatedPace(input)
	};
</script>

<h1>Settings</h1>
<div class="layout">
	<SettingsNav {sections} />
	<div class="sections">
		<SettingSection
			id="athlete"
			title="Athlete"
			description="Your dated FTP, threshold heart rate and threshold pace. Progress and the coach work from the load they produce."
		>
			{#key restoreRevision}
				<ThresholdHistory {...thresholds} />
			{/key}
			<p class="links">
				<a href={resolve('/progress')}>See your load on Progress</a>
				<a href={resolve('/coach')}>Open Coach</a>
			</p>
		</SettingSection>

		<SettingSection
			id="devices"
			title="Devices and permissions"
			description="Pair trainers and sensors. Readings stay on this device."
		>
			<DevicePicker />
			<PermissionStatus />
		</SettingSection>

		<SettingSection
			id="ai"
			title="AI assistant"
			description="A read-only advisor. It never creates or changes plans, targets or workouts."
		>
			<div>
				<SettingRow
					label="Provider"
					value="None in this version"
					detail="The assistant cannot reach an AI service yet, so it sends nothing anywhere."
				/>
			</div>
			<p>
				An API key, once supported, stays in this browser only: it is left out of backups, deleted
				by Erase and sent only to its provider. Before each request the assistant shows exactly what
				will be sent: your question, the conversation you select and at most one workout, plan or
				activity you attach. Chat needs a connection.
			</p>
			<p class="links"><a href={resolve('/chat')}>Open chat</a></p>
		</SettingSection>

		<SettingSection
			id="activities"
			title="Activities"
			description="Bring in past activities and follow their analysis. Both run on this device."
		>
			<StravaImport {importActivities} />
			<AnalysisQueueStatus
				status={async () => (await application()).analysisStatus()}
				retry={async () => (await application()).retryFailedAnalysis()}
			/>
		</SettingSection>

		<SettingSection
			id="recalculate"
			title="Recalculate"
			description="Run the analysis again on every stored activity, on this device."
		>
			<RecalculateAnalysis
				recalculate={async (choice) => (await application()).recalculateAnalysis(choice)}
			/>
		</SettingSection>

		<SettingSection
			id="data"
			title="Data & privacy"
			description="Training, tracks and settings are stored on this device only, with no account and no cloud copy. A backup is a file you keep. Map tiles are the one option here that contacts another server, and only after you turn them on."
		>
			<StorageQuota getQuota={storageQuota()} />
			<BackupSettings
				exportBackup={exportBackup()}
				importBackup={importBackup()}
				onRestored={() => restoreRevision++}
			/>
			<ClimbsExport exportClimbsCsv={async () => (await application()).exportClimbsCsv()} />
			{#key restoreRevision}
				<SnapshotsSettings
					createSnapshot={createSnapshot(bus)}
					deleteSnapshot={deleteSnapshot()}
					listSnapshots={listSnapshots()}
					restoreSnapshot={restoreSnapshot()}
				/>
			{/key}
			<BasemapSettings readBasemap={basemap()} chooseBasemap={chooseBasemap()} />
		</SettingSection>

		<SettingSection id="app" title="App">
			<ColorSchemeSettings
				readColorScheme={colorScheme()}
				chooseColorScheme={chooseColorScheme()}
			/>
			<AppStatus />
		</SettingSection>

		<DangerZone>
			<EraseSettings eraseAllData={eraseAllData()} />
		</DangerZone>
	</div>
</div>

<style>
	.layout {
		display: grid;
		min-width: 0;
	}
	.sections {
		min-width: 0;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.5rem;
		margin: 0;
	}
	.links a {
		min-height: 48px;
	}
	@media (min-width: 900px) {
		.layout {
			grid-template-columns: 12rem minmax(0, 1fr);
			gap: 2rem;
			align-items: start;
		}
	}
</style>
