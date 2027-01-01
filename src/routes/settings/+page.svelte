<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The Settings page: what comes in, what stays here and what goes out, with every choice of the
athlete.
-->
<script lang="ts">
	import { settled } from '$lib/shared-kernel/types';
	import { formatNumber } from '$lib/shared-kernel/format';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		application,
		ai,
		bus,
		devices,
		importActivities as importSource,
		importLock,
		integrations,
		phoneBackup,
		replacing
	} from '$lib/composition';
	import type { AiConnection } from '$lib/contexts/ai-chat/application/dto';
	import type { AnalysisStatus, DoubleActivity } from '$lib/contexts/analysis/application/dto';
	import type { ConnectionDto, SavedDevice } from '$lib/contexts/devices/application/dto';
	import type { IntervalsConnection, SyncStatus } from '$lib/contexts/integrations/application/dto';
	import type { ImportSource, ImportSummary } from '$lib/contexts/outdoor/application/dto';
	import type {
		SnapshotInfo,
		StorageQuota as Quota
	} from '$lib/contexts/persistence/application/dto';
	import type { Result } from '$lib/shared-kernel/types';
	import {
		basemap,
		chooseBasemap,
		chooseColorScheme,
		chooseLanguage,
		colorScheme,
		credits,
		isNative,
		language,
		phoneFileSave
	} from '$lib/contexts/app-shell/module';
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
	import { bikeWeight, chooseBikeWeight } from '$lib/contexts/riding/module';
	import AiSettings from '$lib/contexts/ai-chat/ui/AiSettings.svelte';
	import AnalysisQueueStatus from '$lib/contexts/analysis/ui/AnalysisQueueStatus.svelte';
	import NamedClimbStatus from '$lib/contexts/analysis/ui/NamedClimbStatus.svelte';
	import { ftpNotice } from '$lib/contexts/analysis/ui/ftp-notice';
	import ClimbsExport from '$lib/contexts/analysis/ui/ClimbsExport.svelte';
	import DoubleActivities from '$lib/contexts/analysis/ui/DoubleActivities.svelte';
	import RecalculateAnalysis from '$lib/contexts/analysis/ui/RecalculateAnalysis.svelte';
	import BasemapSettings from '$lib/contexts/app-shell/ui/BasemapSettings.svelte';
	import ColorSchemeSettings from '$lib/contexts/app-shell/ui/ColorSchemeSettings.svelte';
	import { colorSchemeName } from '$lib/contexts/app-shell/ui/color-scheme-names';
	import CreditsSettings from '$lib/contexts/app-shell/ui/CreditsSettings.svelte';
	import LanguageSettings from '$lib/contexts/app-shell/ui/LanguageSettings.svelte';
	import { LANGUAGE_NAMES } from '$lib/contexts/app-shell/ui/language-names';
	import { messages } from '$lib/contexts/app-shell/ui/messages';
	import StravaImport from '$lib/contexts/app-shell/ui/StravaImport.svelte';
	import DevicePicker from '$lib/contexts/devices/ui/DevicePicker.svelte';
	import { pickerCancelled } from '$lib/contexts/devices/ui/permission-copy';
	import IntervalsSettings from '$lib/contexts/integrations/ui/IntervalsSettings.svelte';
	import IntervalsStatus from '$lib/contexts/integrations/ui/IntervalsStatus.svelte';
	import BackupSettings from '$lib/contexts/persistence/ui/BackupSettings.svelte';
	import PhoneBackupSettings from '$lib/contexts/persistence/ui/PhoneBackupSettings.svelte';
	import EraseSettings from '$lib/contexts/persistence/ui/EraseSettings.svelte';
	import SnapshotsSettings from '$lib/contexts/persistence/ui/SnapshotsSettings.svelte';
	import StorageQuota from '$lib/contexts/persistence/ui/StorageQuota.svelte';
	import BikeSetting from '$lib/contexts/riding/ui/BikeSetting.svelte';
	import { browserAppProbe, readAppStatus, type AppStatusRow } from '$lib/ui/settings/app-status';
	import AppStatus from '$lib/ui/settings/AppStatus.svelte';
	import FlowCard from '$lib/ui/settings/FlowCard.svelte';
	import FlowMap from '$lib/ui/settings/FlowMap.svelte';
	import FlowSwitch from '$lib/ui/settings/FlowSwitch.svelte';
	import {
		aiCard,
		analysisValue,
		appValue,
		bikeValue,
		deviceCards,
		doublesValue,
		importCard,
		intervalsCard,
		permissionsCard,
		snapshotsValue,
		storageValue,
		tilesCard,
		type DeviceCard,
		type RunningImport
	} from '$lib/ui/settings/live-values';
	import {
		readPermissions,
		type PermissionProbe,
		type PermissionRow
	} from '$lib/ui/settings/permissions';
	import PermissionStatus from '$lib/ui/settings/PermissionStatus.svelte';
	import SettingIcon, { type SettingIconName } from '$lib/ui/settings/SettingIcon.svelte';
	import SettingsPanel from '$lib/ui/settings/SettingsPanel.svelte';

	/* The open panel is the fragment of the address: Back closes it, and links can open it. */

	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();
	const current = $derived(page.url.hash.slice(1));
	/** The previous history entry is this page without a panel, so Back is a clean close. */
	let opened = false;
	/** One close at a time: a double click on Close must not go back twice and leave Settings. */
	let closing = false;
	/** Takes the open panel out of the address. */
	const clear = () => goto(resolve('/settings'), { replace: true, reset: false });
	/** Closes the open panel. */
	function close() {
		if (!page.url.hash || closing) return;
		// The router records a clicked fragment on hashchange; going back before that gets lost.
		if (history.state === null) return addEventListener('hashchange', close, { once: true });
		closing = true;
		if (opened) history.back();
		else void clear().finally(() => (closing = false));
	}

	/* What the map shows. Null means not read yet and draws as `--`. */
	let activities = $state<number | null>(null);
	/** How much room is used on this device. */
	let quota = $state.raw<Result<Quota> | null>(null);
	/** How far the calculations are. */
	let analysis = $state.raw<Result<AnalysisStatus> | null>(null);
	/** The activities that are here more than once. */
	let doubles = $state.raw<Result<readonly (readonly DoubleActivity[])[]> | null>(null);
	/** The safety copies. */
	let snapshots = $state.raw<Result<SnapshotInfo[]> | null>(null);
	/** The weight of the bike. */
	let bike = $state.raw(bikeWeight()());
	/** The color scheme. */
	let scheme = $state.raw(colorScheme()());
	/** The language. */
	let tongue = $state.raw(language()());
	/** Whether map pictures are allowed. */
	let tiles = $state.raw(basemap()());
	/** The Android app's way to save a file; undefined in a browser. */
	const phoneSave = phoneFileSave();
	/** How the app is installed and whether it works offline. */
	let app = $state.raw<AppStatusRow[] | null>(null);
	/** What the browser allows, such as Bluetooth. */
	let permissions = $state.raw<PermissionRow[] | null>(null);
	/** The connected Intervals.icu account. */
	let intervals = $state.raw<Result<IntervalsConnection | null> | null>(null);
	/** When the app last exchanged data with Intervals.icu. */
	let sync = $state.raw<SyncStatus | null>(null);
	/** The connected AI account. */
	let assistant = $state.raw<Result<AiConnection | null> | null>(null);
	/** The sensors that are connected now. */
	let links = $state.raw<ConnectionDto[]>([]);
	/** The sensors that were connected before. */
	let saved = $state.raw<readonly SavedDevice[]>([]);
	/** How far an import is; null when none runs. */
	let running = $state.raw<RunningImport | null>(null);
	/** How many activities the last import added. */
	let imported = $state<number | null>(null);
	/** What the last automatic FTP estimate changed; empty until one ran. */
	let notice = $state('');

	/** Reads each thing the page shows. */
	const read = {
		/** How many activities there are. */
		async activities() {
			const all = await (await application()).activities();
			if (all.ok) activities = all.value.length;
		},
		/** How much room is used. */
		async storage() {
			quota = await storageQuota()();
		},
		/** How far the calculations are. */
		async analysis() {
			analysis = await (await application()).analysisStatus();
		},
		/** The activities that are here more than once. */
		async doubles() {
			doubles = await (await application()).doubles();
		},
		/** The safety copies. */
		async snapshots() {
			snapshots = await listSnapshots()();
		},
		/** The weight of the bike. */
		bike() {
			bike = bikeWeight()();
		},
		/** The color scheme. */
		scheme() {
			scheme = colorScheme()();
		},
		/** The language. */
		language() {
			tongue = language()();
		},
		/** Whether map pictures are allowed. */
		tiles() {
			tiles = basemap()();
		},
		/** How the app is installed. */
		async app() {
			app = await readAppStatus(browserAppProbe(isNative()));
		},
		/** What the browser allows. */
		async permissions() {
			permissions = await readPermissions(navigator as unknown as PermissionProbe);
		},
		/** The Intervals.icu account. */
		async intervals() {
			const module = await integrations();
			const status = await module.syncStatus();
			sync = status.ok ? status.value : null;
			intervals = await module.connection();
		},
		/** The AI account. */
		async assistant() {
			assistant = await (await ai()).connection();
		},
		/** The sensors that were connected before. */
		async devices() {
			saved = await (await devices()).status.saved();
		}
	};
	/** After a restore everything may differ, also what a panel has open. */
	const readAll = () => Promise.all(Object.values(read).map((one) => one()));

	/** Run a panel's command, then read again what the map shows about it. */
	const thenRead =
		<A extends unknown[], R>(run: (...args: A) => R, ...after: (() => unknown)[]) =>
		(...args: A): R => {
			const result = run(...args);
			/** Reads the values on the page again after a change. */
			const reread = () => after.forEach((one) => void one());
			void Promise.resolve(result).then(reread, reread);
			return result;
		};

	onMount(() => {
		void readAll();
		let stopped = false;
		/** Stops following the sensors. */
		let stopLinks = () => {};
		void devices().then((module) => {
			if (!stopped) stopLinks = module.status.subscribe((next) => (links = next));
		});
		// Analysis and import report per job; the map redraws at most every second and quarter.
		let last = 0;
		/** Shows progress, but not more often than this many milliseconds. */
		const calm = (ms: number, show: () => void) => {
			const now = performance.now();
			if (now - last < ms) return;
			last = now;
			show();
		};
		const stops = [
			bus.on('AnalysisProgress', () => calm(1000, () => void read.analysis())),
			bus.on('AnalysisQueueDrained', () => void read.analysis()),
			bus.on('FtpEstimated', (event) => (notice = ftpNotice(event))),
			bus.on('ImportDecoding', (reading) =>
				calm(250, () => {
					if (running) running = { ...running, reading };
				})
			),
			bus.on('ImportProgress', (saving) =>
				calm(250, () => {
					if (running) running = { ...running, saving };
				})
			)
		];
		return () => {
			stopped = true;
			stopLinks();
			for (const stop of stops) stop();
		};
	});

	/** Import one Strava archive or activity file, and show how far it is. */
	async function importActivities(source: ImportSource): Promise<Result<ImportSummary>> {
		running = { reading: null, saving: null };
		imported = null;
		try {
			const result = await importSource(source);
			if (result.ok) imported = result.value.imported;
			return result;
		} finally {
			running = null;
			void read.activities();
			void read.doubles();
			void read.storage();
			void read.analysis();
		}
	}

	/** The device whose switch is waiting for the browser, and the last refusal per device. */
	let switching = $state('');
	/** Why a sensor could not be connected, in words, for each sensor. */
	let refused = $state<Record<string, string>>({});
	/** The sensors to show. */
	const shown = $derived(deviceCards(links, saved));
	/** What stands under the name of a sensor. */
	const deviceState = (device: DeviceCard) =>
		switching === device.id
			? { on: false, text: m.connecting }
			: !device.on && refused[device.id]
				? { on: false, text: refused[device.id]!, problem: true }
				: device;
	/** Connects or disconnects a sensor. */
	async function switchDevice(device: DeviceCard, on: boolean) {
		switching = device.id;
		delete refused[device.id];
		const result = await settled(async () => {
			const module = await devices();
			return on ? module.reopen(device.protocol, device.id) : module.disconnect(device.protocol);
		});
		if (!result.ok && !pickerCancelled(result.error)) refused[device.id] = result.error;
		switching = '';
		void read.devices();
	}
	/** The icon of a sensor. */
	const deviceIcon = ({ kind }: DeviceCard): SettingIconName =>
		kind === 'trainer' ? 'bike' : kind === 'hr' ? 'heart' : kind === 'cps' ? 'power' : 'sensor';

	// A backup restore can replace snapshot metadata. Remount the list so old selections and
	// confirmations cannot carry over to the newly restored data.
	/** Goes up after a backup was put back, so the lists start afresh. */
	let restoreRevision = $state(0);
	/** Read everything again after a backup was put back. */
	function afterRestore() {
		restoreRevision++;
		void readAll();
	}
	/** Android's own backup; undefined outside the Android app. */
	const phone = phoneBackup();

	/** What stands under Intervals.icu. */
	const intervalsState = $derived(intervalsCard(intervals, sync));
	/** What stands under the AI. */
	const aiState = $derived(aiCard(assistant));
	/** What stands under the map pictures. */
	const tilesState = $derived(tilesCard(tiles));
	/** Everything that is kept on this device, with its present value. */
	const kept = $derived<[string, SettingIconName, string, string][]>([
		['storage', 'storage', m.settings_storage, storageValue(quota)],
		['analysis', 'analysis', m.settings_analysis, analysisValue(analysis)],
		['doubles', 'doubles', m.settings_doubles, doublesValue(doubles)],
		['snapshots', 'snapshots', m.settings_snapshots, snapshotsValue(snapshots)],
		['bike', 'bike', m.settings_bike_weight, bikeValue(bike)],
		[
			'colors',
			'colors',
			m.color_scheme_title,
			scheme.ok ? colorSchemeName(scheme.value.choice) : m.cant_read
		],
		[
			'language',
			'language',
			m.language_title,
			tongue.ok
				? tongue.value.choice === 'system'
					? m.language_system
					: LANGUAGE_NAMES[tongue.value.choice]
				: m.cant_read
		],
		['status', 'app', m.settings_status, appValue(app)],
		['licenses', 'licenses', m.licenses, 'Apache 2.0']
	]);
</script>

<svelte:window
	onhashchange={(event) => {
		opened = !new URL(event.oldURL).hash && !!page.url.hash;
		closing = false;
	}}
/>
<svelte:document
	onvisibilitychange={() => {
		// Permissions and updates change elsewhere while this tab is hidden.
		if (document.visibilityState !== 'visible') return;
		void read.permissions();
		void read.app();
	}}
/>

<h1 class="visually-hidden">{m.pages.settings}</h1>
{#if notice}<p role="status">{notice}</p>{/if}
<FlowMap>
	{#snippet incoming()}
		{#each shown.cards as device (device.id)}
			<FlowCard
				icon={deviceIcon(device)}
				title={device.name}
				panel="devices"
				state={deviceState(device)}
			>
				{#snippet control()}
					{#if device.usable}
						<FlowSwitch
							label={device.name}
							on={device.on}
							disabled={switching !== ''}
							onchange={(on) => switchDevice(device, on)}
						/>
					{/if}
				{/snippet}
			</FlowCard>
		{/each}
		<FlowCard
			icon="add"
			title={m.settings_devices}
			panel="devices"
			state={{ on: false, text: shown.more ? m.devices_more(shown.more) : m.devices_none }}
			action={m.action_add}
		/>
		<FlowCard
			icon="import"
			title={m.settings_files}
			panel="import"
			state={importCard(running, imported)}
			action={m.import_title}
		/>
		<FlowCard
			icon="permissions"
			title={m.settings_permissions}
			panel="permissions"
			state={permissionsCard(permissions)}
			action={m.action_open}
		/>
	{/snippet}

	{#snippet here()}
		<p class="total">
			<span class="number">{activities === null ? '--' : formatNumber(activities)}</span>
			{m.activities_word(activities ?? 0)}
		</p>
		<ul class="rows">
			{#each kept as [id, icon, title, value] (id)}
				<li>
					<a href="#{id}" aria-haspopup="dialog">
						<SettingIcon name={icon} /><span class="name">{title}</span><span>{value}</span>
					</a>
				</li>
			{/each}
			<li class="erase">
				<a href="#erase" aria-haspopup="dialog">
					<SettingIcon name="erase" /><span class="name">{m.erase_local_data}</span>
				</a>
			</li>
		</ul>
	{/snippet}

	{#snippet outgoing()}
		<FlowCard
			icon="intervals"
			title="Intervals.icu"
			panel="intervals"
			state={intervalsState}
			action={intervals?.ok && intervals.value ? m.action_open : m.action_connect}
		/>
		<FlowCard
			icon="ai"
			title={m.pages.chat}
			panel="ai"
			state={aiState}
			action={assistant?.ok && assistant.value ? m.action_open : m.action_connect}
		/>
		<FlowCard
			icon="tiles"
			title={m.basemap_title}
			panel="map"
			state={tilesState}
			action={tilesState.on ? m.action_open : m.action_turn_on}
		/>
		<FlowCard
			icon="backup"
			title={m.settings_backups}
			panel="backups"
			state={{ on: false, text: m.backups_state }}
			action={m.action_back_up}
		/>
		<FlowCard
			icon="climbs"
			title={m.pages.climbs}
			panel="climbs"
			state={{ on: false, text: m.climbs_state }}
			action={m.action_export}
		/>
	{/snippet}
</FlowMap>

<SettingsPanel id="devices" title={m.settings_devices} {current} onclose={close}>
	<DevicePicker onchange={(known) => (saved = known)} />
</SettingsPanel>
<SettingsPanel id="import" title={m.import_title} {current} onclose={close} keep>
	<StravaImport {importActivities} />
</SettingsPanel>
<SettingsPanel id="permissions" title={m.settings_permissions} {current} onclose={close}>
	<PermissionStatus />
</SettingsPanel>

<SettingsPanel id="storage" title={m.settings_storage} {current} onclose={close}>
	<StorageQuota getQuota={thenRead(storageQuota(), read.storage)} />
</SettingsPanel>
<SettingsPanel id="analysis" title={m.settings_analysis} {current} onclose={close}>
	<AnalysisQueueStatus
		status={async () => (await application()).analysisStatus()}
		retry={thenRead(async () => (await application()).retryFailedAnalysis(), read.analysis)}
	/>
	<RecalculateAnalysis
		recalculate={thenRead(
			async (choice) => (await application()).recalculateAnalysis(choice),
			read.analysis
		)}
	/>
</SettingsPanel>
<SettingsPanel id="doubles" title={m.settings_doubles} {current} onclose={close}>
	<DoubleActivities
		groups={doubles}
		href={(id) => resolve('/activity/[id]', { id })}
		remove={thenRead(
			async (id) => (await application()).deleteActivity(id),
			read.doubles,
			read.activities,
			read.analysis
		)}
	/>
</SettingsPanel>
<SettingsPanel id="snapshots" title={m.settings_snapshots} {current} onclose={close}>
	{#key restoreRevision}
		<SnapshotsSettings
			createSnapshot={thenRead(createSnapshot(bus), read.snapshots)}
			deleteSnapshot={thenRead(deleteSnapshot(), read.snapshots)}
			listSnapshots={listSnapshots()}
			restoreSnapshot={thenRead(restoreSnapshot(bus, replacing), readAll)}
		/>
	{/key}
</SettingsPanel>
<SettingsPanel id="bike" title={m.settings_bike} {current} onclose={close}>
	<BikeSetting read={bikeWeight()} choose={thenRead(chooseBikeWeight(), read.bike)} />
</SettingsPanel>
<SettingsPanel id="colors" title={m.color_scheme_title} {current} onclose={close}>
	<ColorSchemeSettings
		readColorScheme={colorScheme()}
		chooseColorScheme={thenRead(chooseColorScheme(), read.scheme)}
	/>
</SettingsPanel>
<SettingsPanel id="language" title={m.language_title} {current} onclose={close}>
	<LanguageSettings
		readLanguage={language()}
		chooseLanguage={thenRead(chooseLanguage(), read.language)}
	/>
</SettingsPanel>
<SettingsPanel id="status" title={m.settings_status} {current} onclose={close}>
	<AppStatus />
	<NamedClimbStatus status={async () => (await application()).namedClimbCatalog()} />
	<IntervalsStatus
		readConnection={async () => (await integrations()).connection()}
		readSyncStatus={async () => (await integrations()).syncStatus()}
		readImportStatus={async () => (await integrations()).importStatus()}
		readPlanSync={async () => (await integrations()).planSyncStatus()}
	/>
</SettingsPanel>
<SettingsPanel id="licenses" title={m.settings_licenses_credits} {current} onclose={close}>
	<CreditsSettings credits={credits()} />
</SettingsPanel>
<SettingsPanel id="erase" title={m.erase_local_data} {current} onclose={close} keep>
	<EraseSettings eraseAllData={eraseAllData(importLock)} />
</SettingsPanel>

<SettingsPanel id="intervals" title="Intervals.icu" {current} onclose={close} keep>
	<IntervalsSettings
		readConnection={async () => (await integrations()).connection()}
		connect={thenRead(async (key) => (await integrations()).connect(key), read.intervals)}
		disconnect={thenRead(async () => (await integrations()).disconnect(), read.intervals)}
		readImportStatus={async () => (await integrations()).importStatus()}
		importHistory={thenRead(
			async (input) => (await integrations()).importHistory(input),
			read.activities,
			read.doubles,
			read.storage
		)}
		importThresholds={async () => (await integrations()).importThresholds({ force: true })}
		readSyncStatus={async () => (await integrations()).syncStatus()}
		syncPlan={async (input) => (await integrations()).syncPlan(input)}
		importPlan={async () => (await integrations()).importPlan()}
		readPlanSync={async () => (await integrations()).planSyncStatus()}
		readHasPlan={async () => (await integrations()).hasPlan()}
		readOAuthConfig={async () => (await integrations()).oauthConfig()}
		beginOAuth={async (origin) => (await integrations()).beginOAuth(origin)}
	/>
</SettingsPanel>
<SettingsPanel id="ai" title={m.pages.chat} {current} onclose={close}>
	<AiSettings
		readConnection={async () => (await ai()).connection()}
		connect={thenRead(async (key, model) => (await ai()).connect(key, model), read.assistant)}
		chooseModel={async (model) => (await ai()).chooseModel(model)}
		disconnect={thenRead(async () => (await ai()).disconnect(), read.assistant)}
		listModels={async (key) => (await ai()).listModels(key)}
	/>
	<p class="links"><a href={resolve('/chat')}>{m.open_chat}</a></p>
</SettingsPanel>
<SettingsPanel id="map" title={m.basemap_title} {current} onclose={close}>
	<BasemapSettings readBasemap={basemap()} chooseBasemap={thenRead(chooseBasemap(), read.tiles)} />
</SettingsPanel>
<SettingsPanel id="backups" title={m.settings_backups} {current} onclose={close} keep>
	{#if phone}<PhoneBackupSettings phoneBackup={phone} onRestored={afterRestore} />{/if}
	<BackupSettings
		exportBackup={exportBackup(phoneSave)}
		importBackup={importBackup(bus, replacing)}
		onRestored={afterRestore}
	/>
</SettingsPanel>
<SettingsPanel id="climbs" title={m.pages.climbs} {current} onclose={close}>
	<ClimbsExport
		exportClimbsCsv={async () => (await application()).exportClimbsCsv()}
		save={phoneSave &&
			(async (csv) =>
				void (await phoneSave(new Blob([csv], { type: 'text/csv' }), { fileName: 'climbs.csv' })))}
	/>
</SettingsPanel>

<style>
	.total {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 0.6rem;
		margin: 0;
		font-size: 1.05rem;
	}
	.number {
		font-size: clamp(2.6rem, 5vw, 3.8rem);
		font-weight: 750;
		letter-spacing: -0.055em;
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows li {
		border-block-start: 1px solid color-mix(in srgb, var(--color-text) 25%, transparent);
	}
	.rows a {
		display: flex;
		gap: 0.9rem;
		min-height: 52px;
		padding-block: 0.35rem;
		box-sizing: border-box;
		color: var(--color-text);
		font-weight: 400;
		line-height: 1.35;
		text-decoration: none;
	}
	.rows a:hover .name {
		text-decoration: underline;
	}
	.rows a > :global(svg) {
		color: var(--action);
	}
	.rows a:focus-visible {
		outline-color: var(--action);
	}
	.name {
		flex: 1;
		font-weight: 600;
	}
	.rows a > span:last-child:not(.name) {
		text-align: end;
	}
	.rows .erase {
		margin-block-start: 0.75rem;
	}
	.rows .erase a,
	.rows .erase a > :global(svg) {
		color: var(--color-danger);
	}
	.links {
		margin: 0;
	}
</style>
