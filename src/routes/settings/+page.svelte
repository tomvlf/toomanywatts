<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import DevicePicker from '$lib/contexts/devices/ui/DevicePicker.svelte';
	import BikeSetting from '$lib/contexts/riding/ui/BikeSetting.svelte';
	import { bikeWeight, chooseBikeWeight } from '$lib/contexts/riding/module';
	import { application, ai, bus, integrations, outdoor } from '$lib/composition';
	import AiSettings from '$lib/contexts/ai-chat/ui/AiSettings.svelte';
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
		<SettingSection id="devices" title="Devices and permissions">
			<DevicePicker />
			<PermissionStatus />
		</SettingSection>

		<SettingSection id="bike" title="Bike">
			<BikeSetting read={bikeWeight()} choose={chooseBikeWeight()} />
		</SettingSection>

		<SettingSection id="ai" title="AI assistant">
			<AiSettings
				readConnection={async () => (await ai()).connection()}
				connect={async (key, model) => (await ai()).connect(key, model)}
				chooseModel={async (model) => (await ai()).chooseModel(model)}
				disconnect={async () => (await ai()).disconnect()}
			/>
			<p class="links"><a href={resolve('/chat')}>Chat</a></p>
		</SettingSection>

		<SettingSection id="intervals" title="Intervals.icu">
			<IntervalsSettings
				readConnection={async () => (await integrations()).connection()}
				connect={async (key) => (await integrations()).connect(key)}
				disconnect={async () => (await integrations()).disconnect()}
				readImportStatus={async () => (await integrations()).importStatus()}
				importHistory={async (input) => (await integrations()).importHistory(input)}
				importThresholds={async () => (await integrations()).importThresholds()}
				readSyncStatus={async () => (await integrations()).syncStatus()}
			/>
		</SettingSection>

		<SettingSection id="activities" title="Activities">
			<StravaImport {importActivities} />
			<AnalysisQueueStatus
				status={async () => (await application()).analysisStatus()}
				retry={async () => (await application()).retryFailedAnalysis()}
			/>
		</SettingSection>

		<SettingSection id="recalculate" title="Recalculate">
			<RecalculateAnalysis
				recalculate={async (choice) => (await application()).recalculateAnalysis(choice)}
			/>
		</SettingSection>

		<SettingSection id="data" title="Data & privacy">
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

		<SettingSection id="licenses" title="Licenses & credits">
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
