# EVConnect implementation and teammate handoff

## Recommendations and display precision

Set GROQ_API_KEY in the API service environment to enable optional tips. GROQ_MODEL defaults to llama-3.1-8b-instant. POST /api/v1/advice accepts role-specific metrics without free text, account identifiers or coordinates. The single API process caches matching results for ten minutes and limits outbound calls to twenty per minute. The local recommendation stays visible on timeout, missing credentials or invalid responses. Sandbox sessions always use calculated advice locally.

Distances and percentages use two decimals. Counts stay integral and map coordinates keep their precision. Tested a checked 10 km scooter trip from Shivajinagar to Hinjewadi with two distinct stations and the map resizing to 380 px, plus calculator-based candidate recommendations at 380 and 1280 px. Groq responses were mocked.

## Live driver registration

Normal web and Android sign-up creates a driver account. Only the sandbox registration link uses /register?sandbox=1. The API checks the stored registration date in IST before creating a reservation. Non-demo accounts registered on 19 December 2026 can explore and get quotes but cannot book live, including after the exhibition. Other registration dates and team accounts keep standard access. Eight backend tests cover access and date boundaries. Browser tests use intercepted registration responses and local sandbox storage.

## Destination chargers and trip estimates

If the direct trip is within the vehicle's current range, show up to two distinct compatible operating stations nearest the destination. Live results use road distance. Sandbox distances are estimates. Waiting time breaks ties between bays at a station. The 15% reserve still governs stop planning. Show direct driving time and arrival charge separately when the destination is within range but below reserve.

The sandbox now passes longitude first to the route map and estimates the charge needed for the remaining leg plus reserve. Checked Shivajinagar to Hinjewadi at 380 and 1280 px with 100 km full range and 30% or 80% battery, including the station link. Twenty backend checks passed. The traffic integration test requires local PostGIS and could not connect.

## Exhibition sandbox · 18 December 2026

Car and scooter visitors start on the shared charger map. Station cards in both views keep the sandbox prefix and search filters. The wordmark returns visitors to the role selector. Operator QR station links stay inside the current workspace.

The exhibition web build passed four local sandbox tests in Chrome. At 390 and 768 px, visitors opened Lonavala through station cards, booked independently and opened their passes through navigation. At 1366 px, the scooter visitor switched to List, opened a station, returned with filters and visited Trips, Bookings and My vehicle. The role test covers the operator board, simulated charging and planner results.

See the [local rehearsal and rollout guide](exhibition-sandbox.md). The sandbox uses the same role components, with a tab-local request handler and timer in place of live API and socket connections. Use the sandbox selector for visitors. The old credential shortcuts are removed. The web flags are build-time settings. Server-side private access requires the separate API settings and password rotation described in the guide. No hosted changes have been made.

Local production build, lint, TypeScript and six Playwright checks passed, including phone, tablet and desktop sizes. The data test exercised 100 sessions across all 24 IST hours. A local load run of 100 simultaneous entry clients completed 1,200 HTTP requests with median 7.148 seconds and p95 7.275 seconds per client. A separate test with an unreachable database rejected anonymous API, WebSocket and OCPP connections. PostGIS tests and end-to-end private live hardware verification remain blocked by Docker Desktop startup. No hosted performance claim is implied.

## Android startup 1.0.1

The bundled app opens sign-in or the driver area from the local session while the API wakes in the background. A stalled launch offers a reload after 10 seconds. Mobile login and registration requests time out after 60 seconds. Check registration status before resubmitting if the response was lost.

Built the debug APK and verified its signer against version 1.0. In Chrome at 380 and 1280 px, the exported mobile root reached driver sign-in with the health request held open. The hosted health endpoint responded separately. Native device startup and saved-session recovery remain unverified.

## Operator schedule

Timetable opens by default. Choose List in Schedule layout to expand individual bay histories. Station performance shows percentages and measured waits to two decimal places. Open a bay's Service log for monitored hours, interruptions and service records. Active alerts remain visible when collapsed.

Checked both schedule views with mocked API responses and the Lonavala sandbox performance summary with service logs at 380 and 1280 px in the production web build.

Use the schedule dropdown to switch between **List** and **Timetable**. List opens with each bay expanded. Timetable compares bays in hourly rows, showing the current hour and the next three or all active hours today. Each entry spans every hour it overlaps. Empty cells indicate no scheduled activity. Check bay status before assigning a vehicle. **Now & next** shows charging progress, current and next reservations and the last completed session. **Whole day** shows remaining bookings for the IST day and the three most recent completed sessions per bay, with an option to expand earlier sessions. Session times, duration, energy and billed amount come from the operator dashboard. A booking window and estimated charging finish can differ. Existing bay clearance, repair and fault controls are in the bay header.

Verified the production web build on `/operator` at 380 and 1280 px using Playwright with mock station responses. Coverage includes switching views, an offline bay, active charging, the next driver, expanding and collapsing history, and opening and cancelling the fault dialog. Live API and simulator verification remains pending.

## Walk-in activity and booking deposit

Apply database migration `0020` with the updated API. The operator can search for a model, choose a duration or a battery target, then record the arrival. Battery targets use the selected catalogue capacity. End times are estimates using pilot charger power and published AC limits where available. The board rechecks the reservation buffer at start. Walk-in activity shows the latest 50 queue sessions with model, bay, times, kWh and billed amount. Older queue entries continue to use their saved energy targets.

New paid reservations have a ₹75 deposit. At the end of charging, the simulated payment ledger applies up to the billed amount and releases any remainder. My bookings shows the metered bill, deposit credit and balance. The final charger reading can update the bill after timeout. Earlier reservations keep their recorded deposits. The staged zero-deposit exhibition passes remain available. Razorpay remains in test-order mode and requires checkout and capture support for gateway settlement.

Verified migration `0020` on local PostGIS and checked the production frontend build. The browser demo exercises model search, duration, battery percentage and the activity log at 380 px and 1280 px. The owner browser test checks the ₹75 quote. API tests cover full, partial and zero deposit credit, including a corrected final meter reading.

## Operator station outlook · 18 December 2026

In the backend, `python -m app.seed.operator_history` previews a rolling 14-day sample for Meera's two Lonavala pilot bays. Add `--apply` to save it. This is a one-time backfill. Run it again to fill newly elapsed days. It skips existing sessions and reservation slots, uses a dedicated synthetic identity and records simulated unmet demand only during concurrent charging. These requests also contribute to planner results. Use a clean database for the standard browser story.

The operator dashboard ranks bays and charger configurations by completed session count. Occupancy divides completed charging time by elapsed bay time at each IST hour using the current inventory. Sessions that cross an hour contribute to each interval. This excludes idle parking and unfinished sessions. The forecast uses previous complete weekdays or weekend days.

Checked the production build against local PostGIS with the simulator, including eleven browser tests. On a separate seeded API, ran the operator history test at 380 and 1280 px with `E2E_OPERATOR_HISTORY=1` and `npm run e2e -- -g "station outlook"`. The test opens hourly and daily details. Eight dashboard and insights backend tests passed.

## Trip planning with traffic and destination chargers · 17 December 2026

Car trips get route distance, geometry, driving time and delay from the same TomTom route response. The planner prefers a route that keeps the 15% reserve, then compares traffic delay and driving time. If charging is required, it checks the available routes for an itinerary with compatible stops and an open schedule. OSRM supplies road-network estimates when TomTom is unavailable and measures driving distance to charging stops. The interface labels those estimates and distinguishes direct-route traffic from estimated detour timing.

The first result shows estimated arrival battery. For a direct trip, the planner lists up to two compatible pilot stations within 10 km by road that can be reached while preserving the reserve. It ranks bays with an estimated 15-minute opening first, then orders by road distance. Other nearby options carry an explicit service or availability status. The cards link to the station and its slots. The routing service supplies distance and drive time for car trips. Checked distance is available when automatic routing fails and remains required for two-wheelers, which use permitted routes supplied by the driver.

A read-only check of the deployed API confirmed that the existing car trip already uses TomTom on its primary route. A local run of the updated backend against OSRM and the pilot inventory ranked Hinjewadi IT Park and Wakad by road distance and showed both as out of service. Chrome checked the production build at 360, 1024 and 1366 px with fixtures for route selection, destination chargers, a required charging stop and the checked-distance fallback. Twenty focused backend tests passed. The disposable PostGIS database was unavailable for the full database-backed suite.

## EVConnect wordmark · 17 December 2026

The full EVConnect wordmark uses the supplied green charging plug and car silhouette. The public homepage, account flow, signed-in headers and Android connection screen use the same artwork. The browser tab and native Android launcher use the compact plug.

Chrome verified the production web build on the homepage, sign-in, registration, driver, operator and planner screens at 320, 390, 768, 1024 and 1366 px. Workspace checks used mocked API responses and confirmed keyboard navigation from the brand link. All three access tests passed. The mobile static export loaded the connection and sign-in wordmarks at 320, 390 and 844 px with a mocked health check. Capacitor regenerated the Android launcher icons and splash assets. No APK or physical device was used for this review.

## Hosted operator live board · 17 December 2026

The hosted station list returned HTTP 500 because the FastAPI runtime role lacked access to `operator_station_assignments`. The hosted database now grants that role read-only access through a role-specific row-level security policy. FastAPI still checks the signed-in operator’s station assignment. The demo operator could sign in and load the station list and dashboard through the deployed Next.js proxy.

[Alembic revision 0018](../backend/alembic/versions/0018_operator_assignment_runtime_access.py) records the fix for future deployments. The permission change was applied directly to the hosted database so the running Render release can continue to start with revision `0017`. The next backend release that includes `0018` will record it through the normal startup migration.

## EV owner workspace · 17 December 2026

The owner shell uses the homepage wordmark, paper header and serif titles. Find chargers pairs the map with station cards and refreshes station data every 30 seconds while visible. Station details quote a selected window. My bookings sorts upcoming passes by start time and shows the check-in window from the API clock. Trip planner pairs the route inputs with an endpoint key, map and arrival summary.

For a scheduled walkthrough see [Saturday exhibition](presentation.md#saturday-exhibition). The opt-in scheduler uses a single local date and the two named showcase accounts. Simulated passes use no payment provider. The standard booking and check-in flows still enforce availability, vehicle compatibility and QR validation.

Web review used a production build with demo profiles enabled, a local PostGIS database and the OCPP simulator. At 390, 1024 and 1366 px, the owner map, list, station, bookings and trip pages fit the viewport. Checks covered a full station, alternative selection, booking confirmation, pass display, cancellation and a manual trip estimate. Backend tests cover repeated staging from opening through 16:59 and the 17:00 cutoff.
## Demand, digital twin and reliability · 18 December 2026

Apply Alembic revision `0019` before starting the updated API. Existing demand records show unknown nearby coverage. Historical sessions lack interruption codes until recorded by the new handlers.

- Drivers can request alternatives from a station with no matching bay using their active vehicle's connectors. An unsuccessful reservation or explicit alternative search records the station reason and checks compatible bays for the requested window within 5 km straight-line distance of the station. Mixed causes are retained. **Too far for me** records driver feedback once per missed request. Viewing quotes alone creates no demand. A retry at the same station, driver, connector and start shares the first observation.
- Planners can open **Demand & digital twin** and position A and B on the map, through station summaries or by coordinates. The read-only comparison uses the same seven-day pilot sample for both scenarios. It replays recorded slots in start order with one connector type per proposal and a 5 km catchment. Simultaneous sessions need distinct bays and one driver cannot occupy overlapping slots. Remaining demand is network-wide. Counts estimate potential capacity, with no adjustment for route distance, power, proprietary access, later bookings or future growth. Only aggregates reach the browser.
- Operator **Insights** refreshes on station events and every 30 seconds. Uptime covers known status intervals over 30 days and treats offline and faulty time as downtime. Occupied and reserved bays count as operational. Session interruptions include faults, emergency stops, power loss, reboot and hard reset. A manual repair or completed service starts a new alert window. The dashboard shows the five latest entries per bay. A service note alone leaves hardware status intact.
- The pilot uses simulated hardware. Current outages trigger immediate checks. Preventive rules flag two faults, two recorded interruptions, three offline transitions or more than 5% downtime after at least 24 monitored hours since service within the window. These are inspection prompts. Calibrating failure probabilities requires labelled hardware history.

Verified locally with a disposable PostGIS database and simulated chargers. Migration and seed rerun passed. The backend suite had 147 passes and one skip, followed by six focused passes after replay changes. The production frontend build and ten browser tests passed. A separate regression test verified map placement and preview restoration at 380 and 1280 px after the layout fix.

## Homepage and account experience · 17 December 2026

The [design system](design-system.md) documents the visual baseline and review procedure for future screens. The public website and account flow establish the pattern. The signed-in workspace work below remains separate.

| Area | Current behavior | Implementation |
| --- | --- | --- |
| Web homepage | **Get started** opens registration. **Sign in** opens login. The station explorer, role descriptions and planning section introduce the pilot. | [Home](../frontend/app/page.tsx) and [BrandLink](../frontend/components/BrandLink.tsx) |
| Login | Users enter credentials or select a sample profile on the pilot. Selection resets errors, masks the password and waits for **Log in**. An authorized return path takes priority over the sample map preset. | [LoginForm](../frontend/app/login/page.tsx) and [AccessLayout](../frontend/components/AccessLayout.tsx) |
| Driver onboarding | Account, vehicle and charging details share a progress indicator. Existing profiles keep the normal dashboard flow. | [SetupFrame](../frontend/components/owner/SetupFrame.tsx) and [VehicleForm](../frontend/components/owner/VehicleForm.tsx) |

### Build and release notes

- The [pilot Blueprint](../render.yaml) sets `NEXT_PUBLIC_DEMO_LOGIN=true` on the web service. Check that setting on independently managed services before building. Next.js embeds the flag at build time. Rebuild after changing it.
- Local development shows sample profiles by default. Set the flag to `false` to hide them. Production builds default to hidden. A mobile build with the flag enabled offers only the two driver profiles.
- Sample credentials in a pilot bundle are public. For a real launch, omit the flag and use a database without active sample accounts. Hiding the panel leaves existing credentials valid.
- Run [account checks](design-system.md#browser-checks) in both modes. Use [the walkthrough](presentation.md) for staged data and the full sign-in flow.

## Android driver app on 7 December 2026

- `NEXT_PUBLIC_BUILD_TARGET=mobile` builds the frontend as a static export that Capacitor 9 bundles into `frontend/android` (app id `com.evconnect.app`). The web build is unchanged: its server-only files are now named `*.web.ts(x)` and only the web build compiles them. Build and phone testing steps are in [MOBILE.md](MOBILE.md).
- The app signs in against FastAPI directly and keeps the token in the Android Keystore through `capacitor-secure-storage-plugin`. A client guard replaces `proxy.ts`; FastAPI still enforces roles. `CORS_ORIGINS` on the Render API now also allows `https://localhost` and `capacitor://localhost`.
- QR check-in: `POST /reservations/{id}/check-in` accepts `bay_code`, the text of a QR printed at the bay, as an alternative to the booking's `qr_token`. A code is an HMAC of the charger id derived from `JWT_SECRET`, so it needs no stored secret; rotating `JWT_SECRET` means reprinting. Operators print codes at `/operator/bay-qr` (new web page, not yet linked from the dashboard) via `GET /operator/stations/{id}/bay-codes`.
- Verified locally: web and mobile builds, lint, typecheck, formatting, backend lint and the database-free bay code tests. The database tests, Playwright and an APK on a real phone still need CI and Android Studio; the APK has not been built yet because this machine has no Android SDK.

### What behaves differently in the app

| Feature | Website | App |
| --- | --- | --- |
| Session | httpOnly cookie through the Next.js proxy | Bearer token in the Keystore; sign in again after `JWT_EXPIRE_MINUTES` (60) |
| Who can use it | Drivers, operators, planners | Drivers only; other roles are told to use the website |
| Station page URL | `/owner/stations/{id}` | `/owner/station/?id={id}` |
| Device location | Browser permission prompt | Android location permission, still asked only on a tap and never stored |
| Check-in | **Simulate QR scan** button | **Scan charger QR** (Google code scanner), with **Check in without scanning** as fallback |
| Navigation | Header links | Bottom tabs: Map, Trips, Bookings, Profile; Android back button |
| Server asleep | Backend status banner | Full-screen **Waking up the server** start screen |
| Offline | Requests fail with a message | Offline banner from `@capacitor/network` |
| Deep links | Normal URLs | `evconnect://owner/...` opens driver screens only |
| Live updates | `/ws/live` | Same unauthenticated `/ws/live`; protecting it is a separate task |

Not done: push reminders (waiting for reliable backend uptime and scheduling, as decided), iOS, release signing.

## Initial live traffic integration on 6 December 2026

- The first integration used TomTom traffic to adjust driving time for the primary OSRM car route. Alternative routes and checked distances used a speed estimate. The 17 December change uses TomTom geometry and times together.
- TomTom Orbis Routing v2 uses a five-minute route cache and a daily soft limit (`TOMTOM_DAILY_SOFT_LIMIT`, default 2000). A missing key, provider error or exhausted quota triggers an OSRM estimate. The API key stays in the backend environment. Scheduled booking ETA refreshes remain future work.

## Vehicle catalogue expansion checked on 6 December 2026

- The four-wheeler group now contains 32 variants across MG, Tata, Mahindra, Hyundai, Kia, Maruti Suzuki, Citroën, Toyota, BMW and Porsche. Each added edition links to a manufacturer page, brochure or launch specification; unknown capacities and range claims remain null rather than inferred.
- BYD, Tesla, VinFast, Mercedes-Benz, Volvo, Audi and MINI have no catalogue editions yet: the manufacturer material available during this check did not establish current India battery/charging editions reliably enough to enumerate. Drivers can still add those vehicles manually.
- The catalogue is served through the existing registration and My vehicle API. The picker now uses type-to-search followed by manufacturer, model and battery/charging edition, while keeping manual entry and clearly displaying unknown catalogue values.

## Charging workflow implemented on 6 December 2026

- The manufacturer catalogue now contains 83 editions: 32 four-wheelers and 51 two-wheelers across the checked brands. The 44 added two-wheeler entries cite manufacturer pages or brochures; unspecified connectors and charging limits remain unknown. Kinetic Green and Matter remain manual-entry brands because accessible manufacturer specifications were not verified.
- Reservations accept a target battery percentage, requested kWh or an explicit 15–480-minute window. A server quote uses the lower of charger power and the confirmed vehicle limit. Energy bookings include a 20% time allowance and ten minutes to return/unplug, rounded up to 15 minutes. The UI shows estimated charging cost, the metered tariff and the credit from the booking deposit. Existing duration-only API requests retain their 30-minute default.
- Bookings store the vehicle specification and tariff at creation. Editing the profile does not change existing reservations. Fault reassignment checks the booked connector, brand/model restrictions and whether a replacement can serve the energy target within the reserved window. The original tariff is honoured. No safe spare means cancellation/refund and a compatible alternative where available.
- Trip planning selects up to 24 candidates along the entire OSRM road route and uses a directed road-distance matrix for each leg. A bounded search evaluates multiple charging stops, arrival/departure SOC, time, recorded wait and price. Every confirmed leg and the destination retain 15% reserve. The UI distinguishes a complete itinerary from optional or incomplete candidates. Pune remains the primary mode, with the 4W Panvel journey as the intercity example.
- Ending charging preserves physical bay occupancy. OCPP `Available` releases a bay only after the transaction has ended. Preparing, suspended and finishing reports retain occupancy. A finished occupied bay blocks new bookings and walk-ins until hardware release or an ownership-checked operator confirmation. The operator sees departure overstay separately from the reserved return buffer. Drivers see approaching-end/completion reminders throughout the owner portal while it is open, polled every 15 seconds. Background push and idle-fee collection are future work.
- The [manufacturer catalogue](vehicle-catalogue.md) provides 39 source-backed variants across Ather, Hero VIDA, MG, Tata, Mahindra, Hyundai, Kia, Maruti Suzuki, Citroën, Toyota, BMW and Porsche: 32 four-wheelers and 7 two-wheelers. Registration and My vehicle use a searchable manufacturer → model → edition picker, prefill only verified values, and retain manual entry. Published range remains reference-only; unknown vehicle power limits stay blank. Specifications are versioned in the repository and served by the backend; each saved profile can retain its catalogue reference.
- Supabase revision `0014` is applied to the existing Tokyo project. Existing bookings keep their original ranges and unknown historic vehicle snapshots. Application tables remain private behind FastAPI, with RLS enabled and anonymous Data API access revoked.

### Verification on 6 December 2026

- Full backend suite passed with 109 tests. After the final booking-lock revalidation change, all 33 focused charging/profile and booking regressions passed, including the added concurrent-operator-edit case.
- Both Playwright scenarios passed on a freshly seeded disposable PostGIS/Redis stack with the OCPP simulator and installed Chrome. They cover manufacturer-prefilled registration, a 135-minute energy booking, immutable booked vehicle details, cancellation, live operator updates, alternative booking, planner demand updates and desktop/mobile layouts.
- Backend lint/format, Alembic schema comparison, generated API types, frontend lint, formatting, TypeScript and production build passed. The browser rehearsal also caught and fixed Leaflet resizing when switching planner layouts.
- A live OSRM route and road-distance matrix both returned 16.0 km for Shivajinagar–Hinjewadi. Automatic 2W routing remains disabled.
- The preview is restored to hosted Supabase with 24 sample stations and 62 simulated chargers. Health, demo login, private reservations, manufacturer catalogue and frontend checks returned HTTP 200. The application environment files were not replaced with test database settings.

## Driver personalization implemented on 5 December 2026

- Registration now includes a vehicle profile. Existing drivers use **My vehicle**. Store class, manufacturer, model, variant, manufacture year, confirmed connectors and current full-charge range, with optional capacity, odometer, measured battery health and charging limits. The current UI edits the active vehicle. Storage permits multiple records with one active record.
- Vehicle compatibility applies to station search, available-bay counts, starting tariffs, detail ordering, booking allocation and alternative suggestions. Two-wheeler chargers require a declared matching brand and any model restrictions as well as the connector. Operators maintain these declarations and access notes in station settings. Existing accounts without a vehicle retain the four-wheeler demo flow.
- **Use my location** requests browser permission only on a click, shows a red user pin and accuracy circle, and offers recentering. Denied or unavailable GPS retains place search. Device coordinates stay out of the page URL and persistent app storage. The verified API preview disables access logging.
- Pune is the default trip mode at an editable 35 km/h. The driver supplies current charge and current full-charge range. Four-wheeler routes use OSRM road distance after submission. A checked road-distance input is available if routing fails. The intercity example ends at Panvel on the Mumbai corridor.
- Car stop suggestions now evaluate the full route and multiple stops as described above. Wait estimates use recorded sessions and bookings. Unknown inputs remain unknown.
- Two-wheelers need a driver-checked permitted road distance for range and ETA. Automatic two-wheeler routing and routed stop ranking need verified vehicle restrictions. The expressway option is disabled for them.
- Station rows show only a secondary amenities assessment, separate from customer reviews. **Around this station** is collapsed below charging details. It fits up to three operator-submitted activities into the selected charging window, including both walks and a ten-minute return buffer. Assessments expire after 90 days. Opening hours remain operator-declared. Empty datasets show **Not assessed**.
- Battery planning uses current real-world range. A separate age scenario uses a driver-entered annual-loss assumption without reducing the entered current range again. A measured health reading requires its measurement date.
- The private pilot has one explicitly simulated LECCS charger, `DEMO-2W`, at the Pune sample station. Recreate it after sample seeding with `python -m app.demo.vehicle_profiles`.

These algorithms use compatibility rules, road distance, recorded schedules and visible assumptions. Personalized energy and duration model training still requires representative observations. Live traffic, verified two-wheeler routing, email verification, background push reminders and idle-fee collection remain future work.

### Research references

- [Browser location permission and accuracy](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition)
- [Ather LECCS interoperability](https://media.atherenergy.com/Press-Release-Jan-08-2026.pdf), [MG Comet charging specifications](https://www.mgmotor.co.in/vehicles/comet-ev-electric-car-in-india/specifications), [Tata Nexon charging specifications](https://ev.tatamotors.com/content/dam/tml/ev/products/nexon/year-2024/ev/promoting-vc/brochure/nexon-ev-mr-and-45-brochure.pdf)
- [Geotab battery ageing study and its fleet scope](https://www.geotab.com/uk/press-release/ev-battery-health-degradation-fast-charging-study/)
- [MSRDC expressway vehicle restrictions](https://msrdc.in/Site/Upload/GR/Mumbai%20%20Pune%20Expressway%20Notification.pdf)
- [OSRM road-routing API](https://project-osrm.org/docs/v5.24.0/api/#route-service)

Status as of 3 December 2026. Start from the current `evconnect/pune-pilot` work, which builds on `stage-4` and includes the planner. Confirm you have the latest VAHAN importer changes from the working tree before branching. See the [PRD](PRD.md), [engineering instructions](AGENTS.md), and [demo walkthrough](presentation.md).

The PoC should let a reviewer see a driver booking arrive on the operator’s timeline, a refused booking raise the measured demand for that area, and the planner surface the resulting change on the map and in the site rankings.

## Finished tasks

| Area | Implemented and verified status |
| --- | --- |
| Stack and access | FastAPI, Next.js, PostgreSQL/PostGIS, Redis, Alembic, Docker Compose, demo seed, and role-based login. The frontend stores the JWT in an HTTP-only cookie and proxies authenticated API requests. |
| Driver | Nearby and corridor station search, list and map, connector and power filters, station detail and live availability, reservation with a test or mock deposit, QR check-in, cancellation, booking history, and a basic trip planner. Full or incompatible requests are logged as unmet demand and can return an alternative station. |
| Booking and simulator | Database-level overlap protection, booking expiry, deposit handling, OCPP 1.6J simulated chargers, and live WebSocket events. |
| Operator | Station switcher, charger onboarding, live timeline, utilisation and revenue KPIs, walk-in queue with measured waiting times, fault and repair controls, unmet-request list, and expansion alert. |
| Planner | Twenty-four-month registration forecast and range, 2025 registration backtest, filterable charger map, H3 candidate cells, ranked site recommendations, and indicative capacity and payback. Unmet requests, utilisation and wait signals affect the score. The map already has station markers and basic popups. |
| Real registration data | The local database contains 47 complete months of VAHAN electric motor-car registrations for MH12 and MH14 combined, January 2023 through November 2026. Chrome confirmed that the local planner uses this series for 4W. The 2025 holdout mean absolute error is 256.6 registrations per month versus 280.8 with the previous year’s monthly counts. December 2026 was partial and excluded. The 2W and 3W series use sample data. |
| Demo and checks | The local browser walkthrough has exercised the booking, operator and planner feedback loop against the full stack. The GitHub browser workflow now separates dependency installation, frontend build, Chrome check and Playwright. Confirm a green remote run on the final handoff commit before merging. |
| Hosted database | The Tokyo Supabase project serves the running pilot's demo accounts, stations, chargers, bookings and VAHAN history. The API, frontend and simulator currently run on the development machine. A shareable pilot still needs protected hosted runtimes. [Deployment notes](supabase.md) |

## Phase 1 — Backend and planner map

**Status (3 December 2026): implemented on `phase-1-planner-map`; the boxes stay open until GitHub CI passes against the real stack.** Local checks used offline backend tests and a temporary stand-in backend.

**Owner: teammate.** Build the planner map flow using the current layout and Leaflet/OpenStreetMap. Confirm which fields the preview, details and layers need, then connect the map to the backend. Use the seeded pilot data for this first pass while verified site data is collected.

- [ ] **Map API data.** Start with [the analytics routes](../backend/app/api/v1/analytics.py) and [response schemas](../backend/app/schemas/analytics.py). They already provide station positions and charger inventory, plus candidate boundaries, demand, utilisation and wait data. Expose any missing fields through role-checked APIs. Useful additions include a score breakdown, traffic and accessibility inputs, and planner-side station availability if the detail view needs it. Keep demand aggregated by H3 cell and use the existing seven-day metrics for the first pass.
- [ ] **Planner heat and demand layers.** Add controls for charger pins, observed demand and site opportunity. Colour H3 cells by recent unmet CCS2 requests for the demand layer, and by the composite recommendation score for the site opportunity layer. Keep the scales separate, show the metric and time window in each legend, and distinguish zero from unavailable data. Show the Pune 4W registration outlook alongside the map at its combined RTO granularity.
- [ ] **Location pins and selection.** Use distinct markers for existing charging stations and candidate sites. Selecting a pin, cell or result row selects the same item on the map and in the list. Keep the selected location and map view when opening or closing its details. Preserve connector and power filters for existing stations.
- [ ] **Quick summary.** Clicking a station shows its name, charger count, connectors and maximum power. Show live availability where the API supplies it. Clicking a candidate shows its label, score, recent unmet requests and nearby fast-charger count. Both previews include a clearly labelled **View full details** action.
- [ ] **Full details.** Station details show the charger inventory and role-appropriate actions. Candidate details show the score and its drivers, the demand window, utilisation, measured walk-in wait where available, forecast provenance, recommended charger size and the payback assumptions. Keep the map or results easy to return to.
- [ ] **End-to-end checkpoint.** Fill a Lonavala slot, then submit a request that cannot be served. With the planner open, verify that the demand layer and site ranking update without a manual refresh, and that the selected item stays open. Check that station and candidate pins each open the correct summary and full details.

## Phase 2 — UI and UX overhaul

**Owner: teammate.** Once the map passes the end-to-end checkpoint, use the working planner view as the foundation for the broader redesign.

- [x] **Public and account design.** Shared brand link, theme colors, account layout, pilot selector and responsive browser checks.
- [ ] **Workspace design.** Apply the design system to navigation, typography, spacing, status labels and loading, error and empty states. Make the driver view quick to use on a phone, the operator view easy to scan during live activity, and the planner map the primary workspace.
- [ ] **Responsive map details.** Refine the pin preview and detail flow with a side panel on desktop and a bottom sheet or dedicated screen on mobile. Keep map position, selection and filters when users return from details.
- [ ] **Driver and operator views.** Bring the same pin-to-preview-to-details flow to driver search, with distance and availability in the preview and booking through the existing station page. Redesign the operator around the live station timeline, actionable walk-in queue and unmet-demand summary. Keep booking, QR check-in, fault handling and role permissions intact.
- [ ] **Interaction checks.** Verify station and candidate selection on desktop and mobile, including details, back navigation and filter state. Provide a keyboard-accessible list for the same places and use labels or symbols alongside colour. Check empty and unavailable layers and rerun the Phase 1 live-update checkpoint.

## Remaining functionality and data work

### PoC priorities

- [ ] **Verified charger inventory and coverage.** Bring in and deduplicate public charger locations for Pune and the corridor with coordinates, connector, power, source and snapshot date. Track those records independently from bookable, simulated stations. Record the provenance for traffic and accessibility features or mark them as sample inputs. [Backtest inputs](presentation.md#real-data-backtest)
- [ ] **2025 site backtest.** Assemble the candidate features as of the end of 2024 and independently verify which public fast-charging stations opened in 2025. Run `app.demo.backtest_sites` and report the number and share of openings in the top-ranked H3 cells. The VAHAN registration holdout is already available. A charger snapshot on its own cannot establish a 2025 opening date. [Backtest procedure](presentation.md#real-data-backtest)
- [ ] **Repeatable pilot data import.** Make the normalized VAHAN input and its export date and filters available through the team’s data handoff. The local extract is gitignored. Keep the real-data intake limited to MH12 and MH14 and use only completed months. If real 2W or 3W forecasts are needed for the pitch, obtain the matching reports for those classes and validate them before import. [Importer instructions](../README.md#planner-data-and-deployment)
- [ ] **Release and rehearsal.** Run the full booking → operator → demand map flow against a disposable stack with the simulator and run GitHub CI on the final commit. Confirm a full Lonavala slot sends the next driver to Khalapur, records unmet demand, and raises Lonavala’s recommendation while the planner is open. Review the redesigned flow with at least one operator or EV owner. Open the merge PR when the handoff is ready, then deploy a private pilot with the required runtimes and a protected live feed. [Browser test](../frontend/e2e/demo.spec.ts) · [Private deployment](supabase.md)

### Further PRD functionality

- [ ] **Planner.** Add a corridor gap finder using verified fast-charger locations and route distance. Add downloadable area and corridor reports after the PoC.
- [ ] **Driver.** Add driver-initiated rescheduling, delay-based suggestions and background fault notifications. Charging time/cost estimates and compatible fault reassignment are implemented. Existing bookings refresh in the portal, and refused requests suggest an alternative.
- [ ] **Operator and booking.** Add driver-facing fault notifications and operator-configurable booking rules. Validate early-use session duration against representative sessions and available battery data. The current estimate uses requested energy and charger power. If the presentation requires a payment-provider checkout, implement the test-mode checkout and verify deposit refunds. The repeatable PoC uses mock payments.

## Where to start in the code

| Area | Entry points |
| --- | --- |
| Planner map and forecast | [Planner page](../frontend/app/planner/page.tsx), [PlannerMap](../frontend/components/planner/PlannerMap.tsx), [ForecastChart](../frontend/components/planner/ForecastChart.tsx) |
| Driver search and station views | [Driver page](../frontend/app/owner/page.tsx), [StationMap](../frontend/components/StationMap.tsx), [booking panel](../frontend/components/owner/BookingPanel.tsx) |
| Operator dashboard | [Operator page](../frontend/app/operator/page.tsx), [operator components](../frontend/components/operator) |
| Demand and site scores | [Planner service](../backend/app/services/planner.py), [analytics routes](../backend/app/api/v1/analytics.py), [live update hook](../frontend/hooks/useLiveStation.ts) |
| Verification | [Playwright story](../frontend/e2e/demo.spec.ts), [CI workflow](../.github/workflows/ci.yml), [agent checks](AGENTS.md#checks-before-handoff) |

### Operator and planner dashboards

The operator overview prioritises physical bay clearance, equipment problems and waiting walk-ins. A walk-in estimate uses dashboard time, connector, bay state, session state, the next reservation and the API's duration multiplier and buffer. Starting still requires the server check. Scheduled occupancy includes future bookings. Utilisation and revenue stop at the current IST hour.

The planner ranks CCS2 opportunities. Each refused driver, station and requested start counts once in the trailing seven days. The operator also groups by connector. Only CCS2 capacity and usage inform utilisation, and only measured walk-in waits earn waiting points. Booked start delay is a separate diagnostic. Registration growth needs twelve historical and twelve forecast months. Station filters affect matching inventory on the map and list, while details preserve the full inventory. Demo totals include synthetic records and any interactive bookings.

### Walk-in scheduling

The dashboard exposes each bay’s next active reservation start independently of the timeline window. The operator UI enables the oldest fitting request per connector. An arrival holds no capacity. Starts recheck the bay under the same row lock used for reservations. A rejected start stays queued. The five-minute turnaround counts towards walk-in admission, subsequent advance bookings and trip estimates. An overdue open session blocks further allocation until closure and confirmed clearance. Booking simulation is disclosed in the role footer. No-deposit passes still show their payment terms.

### December timetable and station outlook

The default timetable covers December 6 through December 19 at noon IST. Completed slots have varied charging duration and power, with revenue calculated from delivered kWh and the charger tariff. Future slots contribute to planned occupancy. Historical refusals are added only for slots where all seeded bays for the connector were booked. The timetable is optional and repeatable.

Operators have one explicit station assignment. Meera opens Lonavala and the Pune operator opens Shivajinagar. Existing logins with one unambiguous station are backfilled. Other multi-station network logins require an explicit assignment before they can access a station. The station’s 14-day history and next-day baseline use station-scoped data. The model averages comparable prior weekdays or weekend days with completed sessions. It needs at least two comparison days.
