<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The Privacy page: what the app stores, what can leave the device, and what the athlete can do
about it.
-->
<div class="privacy">
	<header>
		<h1>Privacy</h1>
		<p class="updated">Last updated 1 January 2027</p>

		<p>
			This app runs in your browser; there is also a test version of an Android app, and this notice
			covers both. There is no account, no server-side database, no analytics, no advertising and no
			tracking. Your training data stays on this device unless you choose to send it somewhere. This
			notice explains what that means in detail, for readers in the European Union, the EEA, the
			United Kingdom, the United States and elsewhere.
		</p>
	</header>
	<section class="short">
		<h2>In short</h2>
		<div>
			<ul>
				<li>
					Workouts, rides, GPS tracks, sensor readings and athlete settings are stored only on this
					device, unless you connect Intervals.icu.
				</li>
				<li>The people who run this site cannot see, read or recover any of it.</li>
				<li>No cookies, analytics, ads, fingerprinting or third-party scripts.</li>
				<li>We do not sell or share personal information, and we never have.</li>
				<li>
					Only three optional features contact other servers: OpenStreetMap map tiles, Intervals.icu
					and Chat (api.mistral.ai). Each is off until you turn it on.
				</li>
			</ul>
		</div>
	</section>
	<section>
		<h2>Who is responsible</h2>
		<div>
			<p>
				This notice covers the site you are using, run by its operator ("we"). The app is
				open-source software that anyone can host; if you reached it through someone else's address,
				that host is responsible for its own server. Because your training data never reaches our
				server, you control it yourself and you, not we, decide how it is used. For questions about
				this notice, see
				<a href="#contact">Contact</a>.
			</p>
		</div>
	</section>
	<section>
		<h2>What stays on your device</h2>
		<div>
			<p>
				The app stores the following in this browser's storage (IndexedDB, local storage and the
				offline cache):
			</p>
			<ul>
				<li>Workouts, plans and your workout library.</li>
				<li>
					Rides, rows, swims and imported activities: power, heart rate, cadence, speed, time and, for
					outdoor activities, GPS position. Swims also keep pool lengths, distance efforts and typed
					entries with their optional RPE. Pool workout progress stays in local storage.
				</li>
				<li>Athlete settings such as FTP, heart-rate thresholds, zones and body weight.</li>
				<li>Coach results, analysis and climb data calculated from the above.</li>
				<li>Preferences such as color scheme, map choice and cockpit layout.</li>
				<li>Your chats, if you use Chat. They are part of a backup.</li>
				<li>
					The start time and sport of activities you deleted, so that an import does not bring them
					back. They are part of a backup too.
				</li>
				<li>If you connect Intervals.icu, your access token or API key, and your athlete ID.</li>
				<li>If you use Chat, your Mistral API key.</li>
				<li>Map tiles you viewed, if you turned tiles on.</li>
			</ul>
			<p>
				Heart rate, body weight and location can count as health or sensitive data under laws such
				as the GDPR and US state health-privacy laws. They are processed only on your device, by
				code running in your browser, and are never sent to us.
			</p>
			<p>
				Anyone who can use this browser profile can open this data. Protect your device with a lock,
				and use a separate browser profile on a shared device.
			</p>
		</div>
	</section>
	<section>
		<h2>Sensors and location</h2>
		<div>
			<p>
				Bluetooth, USB serial and location are used only after you allow them in your browser's own
				permission prompt. Location is read only when you start an outdoor activity or check GPS.
				The app does not record a swim with your phone; you import a watch file or type the swim.
				Readings are stored on this device and are not transmitted, unless you connect
				Intervals.icu. You can withdraw a permission at any time in your browser's site settings.
			</p>
		</div>
	</section>
	<section>
		<h2>Imports and backups</h2>
		<div>
			<p>
				Strava archives and activity files you import are read inside your browser; nothing is
				uploaded. A backup is a file you download and keep. It is as private as the place you store
				it, and it never contains your Intervals.icu access or your Mistral key. Swim backups keep
				the typed marker, optional RPE, pool length and length intervals. Pool workout progress is
				local storage and is not included in the backup.
			</p>
		</div>
	</section>
	<section>
		<h2>What can leave your device</h2>
		<div>
			<h3>Loading this site</h3>
			<p>
				Like any website, the server that delivers the app's files sees your IP address, browser
				type and the files requested. toomanywatts.eu is hosted by Cloudflare, which handles that
				information for us and under its own privacy policy. We keep no access logs, and no training
				data reaches the server. Once installed, the app works offline.
			</p>

			<h3>OpenStreetMap tiles (optional)</h3>
			<p>
				Maps use a plain offline grid by default. If you turn on OpenStreetMap tiles in Settings,
				your browser requests map images for the area you view from tile.openstreetmap.org. That
				shares the area, your IP address and this app's address with the OpenStreetMap Foundation,
				which handles it under its own privacy policy. Your tracks are never sent. Tiles you view
				are kept on this device so maps work offline; turning tiles off or erasing local data
				deletes them.
			</p>

			<h3>Intervals.icu (optional)</h3>
			<p>
				Nothing reaches Intervals.icu until you connect it in Settings. You sign in on intervals.icu
				itself and allow access there; we never see your password. To finish the sign-in, a one-time
				code goes through our server part at Cloudflare to intervals.icu, and your access token
				comes back the same way. That server part keeps neither of them and writes no log. Where
				this sign-in is not offered, you connect with your own API key, which goes straight to
				intervals.icu.
			</p>
			<p>
				The token or key then stays in this browser, is sent only to intervals.icu and never enters
				a backup. While you are connected, the app syncs with intervals.icu by itself, about once an
				hour while it is open: it fetches your new activities, planned workouts, FTP, weight,
				resting heart rate, HRV and sleep, and it uploads the activities you record here after
				connecting, with their sensor readings and GPS track. If you use the coach, it also puts
				your planned sessions, and the plan they belong to, in your Intervals.icu calendar. You can
				also upload one activity or import older history yourself. Planned swims can be sent, but a
				swim you typed here is never uploaded. Nothing is sent during a ride. What you send is then
				handled under Intervals.icu's own privacy policy. Disconnect removes the token or key from
				this browser and keeps what you imported; erasing local data removes both.
			</p>

			<h3>Chat</h3>
			<p>
				AI requests are optional and off until you add your own Mistral API key in Settings. The key
				is stored only in this browser and is sent only to https://api.mistral.ai. One request
				contains your question, the open chat and at most one attached workout, plan or activity —
				never your history by default. When the advisor uses its tools, it may also read your plan,
				workout catalog, training totals and activity summaries, and those readings are sent with
				the request. The page says what a request can contain before you send one, and each answer
				lists what was sent. The advisor can only suggest a change to your plan; nothing is saved
				until you press the button. No AI request is made during a ride.
			</p>
		</div>
	</section>
	<section>
		<h2>The Android app</h2>
		<div>
			<p>
				The Android app is a test version of the same app, and everything above holds for it too:
				read "this phone" for "this browser". It asks for these permissions when a feature needs
				them:
			</p>
			<ul>
				<li>
					Location, to record an outdoor ride or run. It is not read when nothing is recording.
				</li>
				<li>Bluetooth, to connect sensors you choose. It is not used to find out where you are.</li>
				<li>Notifications, to show that a recording is running.</li>
			</ul>
			<p>
				Android can copy an app's data to your Google account by itself. Versions up to 01.2.0 did
				not switch that off, so such a copy may exist; you can turn the backup off and delete it in
				Android's settings. Later versions take part only if you switch that on in Settings,
				Backups. Android then copies one file with your training, GPS tracks and chats, never your
				keys: encrypted to your Google account, or straight to a new phone. Switching it off or
				erasing your data deletes the file on the phone; Google's copy goes with Android's next
				backup, or at once when you delete it in Android's settings. Removing the app removes its
				data from the phone.
			</p>
		</div>
	</section>
	<section>
		<h2>No cookies, no tracking</h2>
		<div>
			<p>
				The app sets no cookies. Browser storage is used only to provide the features you ask for,
				which is strictly necessary under the EU ePrivacy rules, so no consent banner is needed.
				There is no analytics, advertising, social-media plugin, fingerprinting or cross-site
				tracking. Because nothing is tracked, Do Not Track and Global Privacy Control signals need
				no further action: you are already opted out of everything they cover.
			</p>
		</div>
	</section>
	<section>
		<h2>The coach</h2>
		<div>
			<p>
				Coach advice is calculated on your device by fixed, documented rules from your own data. It
				produces no decisions with legal or similarly significant effects. It is training guidance,
				not medical advice; ask a doctor before training if you have a health condition.
			</p>
		</div>
	</section>
	<section>
		<h2>How long data is kept</h2>
		<div>
			<p>
				Data stays in your browser until you delete it. Erase local data in Settings, or clear this
				site's data in your browser, to remove everything, including cached map tiles. We cannot
				delete or restore it for you because we never have it. Data you sent to Intervals.icu stays
				there until you delete it in that service.
			</p>
		</div>
	</section>
	<section>
		<h2>Your rights in the EU, EEA and UK</h2>
		<div>
			<p>
				Under the GDPR and UK GDPR you have the right to access, correct, delete, restrict and port
				your personal data, to object to processing and to withdraw consent at any time. Because
				your data is held only on your device, you can exercise these rights directly:
			</p>
			<ul>
				<li>
					Access and portability: view everything in the app, or download a backup or CSV export.
				</li>
				<li>Correction: edit workouts, activities and athlete settings in the app.</li>
				<li>Deletion: erase local data in Settings or clear site data in your browser.</li>
				<li>
					Withdrawing consent: turn off OpenStreetMap tiles, disconnect Intervals.icu, remove your
					Mistral key or revoke a browser permission.
				</li>
			</ul>
			<p>
				Legal basis: optional connections (map tiles, Intervals.icu, Chat) rely on your consent,
				given when you switch them on (Article 6(1)(a) GDPR, and Article 9(2)(a) for any health data
				you choose to upload). Delivering the site's files relies on our legitimate interest in
				running a secure website (Article 6(1)(f)). The OpenStreetMap Foundation is based in the
				United Kingdom, which has an EU adequacy decision. Intervals.icu may process data outside
				the EEA; its privacy policy explains the safeguards it uses.
			</p>
			<p>
				You may lodge a complaint with your local data protection authority. In the EU you can find
				yours through the European Data Protection Board; in the UK it is the Information
				Commissioner's Office.
			</p>
		</div>
	</section>
	<section>
		<h2>Your rights in the United States</h2>
		<div>
			<p>
				This section covers California (CCPA as amended by the CPRA), Virginia, Colorado,
				Connecticut, Utah, Texas, Oregon and other US states with consumer privacy laws, and
				consumer health data laws such as Washington's My Health My Data Act and Nevada's SB 370.
			</p>
			<ul>
				<li>
					We collect no personal information from you through the app. In the past 12 months we have
					collected none, and we have sold or shared none, including for targeted or cross-context
					behavioral advertising.
				</li>
				<li>
					We collect no sensitive personal information and no consumer health data. Heart rate,
					weight and location stay on your device.
				</li>
				<li>
					You have the right to know, access, correct and delete personal information, to opt out of
					sale, sharing, targeted advertising and profiling, and not to be discriminated against for
					using these rights. As we hold nothing about you, you can use them yourself with the tools
					above, or contact us.
				</li>
				<li>
					When you use OpenStreetMap tiles, Intervals.icu or Chat, you send data to them directly;
					only the sign-in at Intervals.icu passes through our server part, which keeps nothing.
					That is not a sale or sharing by us; their own policies apply.
				</li>
			</ul>
		</div>
	</section>
	<section>
		<h2>Children</h2>
		<div>
			<p>
				The app is not directed at children under 13 in the United States or under 16 in the EU. We
				do not knowingly collect personal information from children, and the app collects none from
				anyone.
			</p>
		</div>
	</section>
	<section>
		<h2>Security</h2>
		<div>
			<p>
				The app is served over HTTPS with a strict content security policy that allows connections
				only to this site, OpenStreetMap tiles, Intervals.icu and the Mistral API (api.mistral.ai).
				It loads no third-party code. Your Intervals.icu token or key is used only at intervals.icu,
				and your Mistral key is sent only to api.mistral.ai.
			</p>
		</div>
	</section>
	<section>
		<h2>Changes to this notice</h2>
		<div>
			<p>
				If this notice changes, the date at the top changes too. We will not start collecting
				personal data or contacting new servers without updating this notice first and, where the
				law requires it, asking for your consent in the app.
			</p>
		</div>
	</section>
	<section>
		<h2 id="contact">Contact</h2>
		<div>
			<p>
				For questions about privacy or this notice, open an issue on the
				<a href="https://github.com/tomvlf/toomanywatts/issues" rel="noopener noreferrer">
					project's GitHub page
				</a>. If you reached this app through another host, contact that host about its server.
			</p>
		</div>
	</section>
</div>

<style>
	.privacy {
		padding-bottom: 2rem;
	}
	h1 {
		margin: 0;
		font-size: 1.625rem;
		font-weight: 700;
		letter-spacing: -0.02em;
	}
	h2 {
		margin: 0;
		font-size: 1.25rem;
		letter-spacing: -0.01em;
	}
	h3 {
		margin: 1.5rem 0 0;
		font-size: 1.0625rem;
	}
	h3:first-child {
		margin-top: 0;
	}
	.updated {
		margin-top: 0.25rem;
		color: var(--color-muted);
	}
	section {
		margin-top: 1.75rem;
		padding-top: 1.75rem;
		border-top: 1px solid var(--color-border-soft);
	}
	section > div {
		max-width: 65ch;
	}
	section > div > :global(:first-child) {
		margin-top: 0.5rem;
	}
	ul {
		padding-left: 1.25rem;
	}
	li + li {
		margin-top: 0.4rem;
	}
	/* A link inside a sentence stays on its line. */
	section a {
		display: inline;
		min-height: 0;
	}
	.short ul {
		padding: 0;
		list-style: none;
		font-size: 1.125rem;
		font-weight: 600;
		line-height: 1.45;
	}
	.short li + li {
		margin-top: 0.75rem;
	}
	@media (min-width: 1000px) {
		section {
			display: grid;
			grid-template-columns: 16rem minmax(0, 1fr);
			gap: 2.5rem;
		}
		section > div > :global(:first-child) {
			margin-top: 0;
		}
	}
</style>
