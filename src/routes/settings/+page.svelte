<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import DevicePicker from '$lib/contexts/devices/ui/DevicePicker.svelte';
	import BikeSetting from '$lib/contexts/riding/ui/BikeSetting.svelte';
	import { bikeWeight, chooseBikeWeight } from '$lib/contexts/riding/module';
	import { application, bus, integrations, outdoor } from '$lib/composition';
	import IntervalsSettings from '$lib/contexts/integrations/ui/IntervalsSettings.svelte';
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
	import CreditsSettings from '$lib/contexts/app-shell/ui/CreditsSettings.svelte';
	import {
		basemap,
		chooseBasemap,
		chooseColorScheme,
		colorScheme,
		credits
	} from '$lib/contexts/app-shell/module';
	import AnalysisQueueStatus from '$lib/contexts/analysis/ui/AnalysisQueueStatus.svelte';
	import RecalculateAnalysis from '$lib/contexts/analysis/ui/RecalculateAnalysis.svelte';
	import ClimbsExport from '$lib/contexts/analysis/ui/ClimbsExport.svelte';
	import AppStatus from '$lib/ui/settings/AppStatus.svelte';
	import DangerZone from '$lib/ui/settings/DangerZone.svelte';
	import PermissionStatus from '$lib/ui/settings/PermissionStatus.svelte';
	import SettingRow from '$lib/ui/settings/SettingRow.svelte';
	import SettingSection from '$lib/ui/settings/SettingSection.svelte';
	import SettingsNav from '$lib/ui/settings/SettingsNav.svelte';

	/** Jump-list order is page order: what the athlete sets most often comes first. */
	const sections = [
		{ id: 'devices', title: 'Devices' },
		{ id: 'bike', title: 'Bike' },
		{ id: 'ai', title: 'AI assistant' },
		{ id: 'intervals', title: 'Intervals.icu' },
		{ id: 'activities', title: 'Activities' },
		{ id: 'recalculate', title: 'Recalculate' },
		{ id: 'data', title: 'Data & privacy' },
		{ id: 'app', title: 'App' },
		{ id: 'licenses', title: 'Licenses' },
		{ id: 'danger', title: 'Danger zone' }
	] as const;

	// A backup restore can replace snapshot metadata. Remount the list so old selections and
	// confirmations cannot carry over to the newly restored data.
	let restoreRevision = $state(0);

	/**
	 * Import one Strava archive or activity file. Composition is awaited first so the
	 * background analysis already listens for the import events and holds during it.
	 */
	async function importActivities(source: ImportSource): Promise<Result<ImportSummary>> {
		await application();
		return (await outdoor()).importStravaArchive({ source });
	}
</script>

<h1>Settings</h1>
<div class="layout">
	<SettingsNav {sections} />
	<div class="sections">
		<SettingSection
			id="devices"
			title="Devices and permissions"
			description="Pair trainers and sensors. Readings stay on this device."
		>
			<DevicePicker />
			<PermissionStatus />
		</SettingSection>

		<SettingSection
			id="bike"
			title="Bike"
			description="Used for virtual shifting and the simulator. It stays on this device, outside backups."
		>
			<BikeSetting read={bikeWeight()} choose={chooseBikeWeight()} />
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
			id="intervals"
			title="Intervals.icu"
			description="Optional link to your Intervals.icu account, with your own API key. Off until you connect it."
		>
			<IntervalsSettings
				readConnection={async () => (await integrations()).connection()}
				connect={async (key) => (await integrations()).connect(key)}
				disconnect={async () => (await integrations()).disconnect()}
				readImportStatus={async () => (await integrations()).importStatus()}
				importHistory={async (input) => (await integrations()).importHistory(input)}
				importThresholds={async () => (await integrations()).importThresholds()}
			/>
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

		<SettingSection
			id="licenses"
			title="Licenses & credits"
			description="The open-source work, map data and workouts this app builds on, and the license each keeps."
		>
			<CreditsSettings credits={credits()} />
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
