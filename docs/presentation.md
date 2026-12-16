# Pune PoC presentation

EVConnect helps drivers find a compatible bay and lets operators and planners see demand a charger map alone would miss.

## Five-minute organizer walkthrough

Open **Sign in** on the homepage. In **Try a role**, look for the **Demo only** badge, select a profile, then click **Log in**. Selecting a profile only fills the two fields. Use separate browser profiles for the driver, operator and planner so each can stay signed in. For manual sign-in, the pilot password is `demo1234` for the four accounts below.

| Choose on sign-in | Account | What to show |
| --- | --- | --- |
| **Scooter rider** | `scooter@demo` | Pune map, brand matching and a busy Deccan Gymkhana booking |
| **Car driver** | `car@demo` | Pune–Mumbai corridor, CCS2 charging quote, Kamshet alternative and QR pass |
| **Operator** | `meera@demo` | Lonavala schedule and unmet requests, then the Kamshet booking |
| **Planner** | `arjun@demo` | Observed demand map, candidate details and MH12/MH14 forecast |

1. **Scooter.** Start at the red Deccan Gymkhana pin or use the station shortcut. Select the staged 30-minute window and choose **Find next best station** when it shows as full. Open Kothrud to show that the VIDA-only bay uses LECCS too, but is incompatible with the Ather. Open **Around this station** to see mapped amenities and a link to current ratings. Two-wheeler trip planning uses a driver-checked permitted distance.
2. **Car.** Open Lonavala at the staged time. Choose battery percentage and enter **30% to 65%**. The full window displays an alternative search without a deposit prompt. Follow the Kamshet suggestion and review the available bay's time, cost and separate test deposit. Confirm and open **My bookings** to show the QR pass.
3. **Operator and planner.** Open Lonavala to show grouped unmet requests by connector and reason, the busiest requested hours and the difference between scheduled occupancy and actual charging. Switch to Kamshet to see its own booking. In the planner, open Lonavala on **Observed demand** and show the demand change. The exact rank depends on existing activity. Open the Pune forecast and point out the data provenance per vehicle class.
4. **If asked about arrival.** A driver can check in starting 15 minutes before the slot. Use **Simulate QR scan** on the website after check-in opens. An Android driver can scan the code at the assigned bay. A connected simulator is required to show meter updates. A bay can stay occupied after charging ends.

## Prepare before presenting

From `backend/`, run `.\.venv\Scripts\python.exe -m app.demo.showcase --traffic` on the configured pilot database shortly before the walkthrough. The command prints the first staged start time in IST. Use that exact time for both drivers. It adds fixture accounts and eight labelled scooter bays once, and stages only synthetic bookings for Deccan and Lonavala. Re-run immediately before a later session. The sample bookings expire under the standard grace rules and the command leaves existing customer reservations in place.

If a station has a conflicting live booking, an occupied bay or a hardware fault, the command reports it. Verify the actual quote before presenting. Keep a fallback open at an available station such as Kothrud or Khalapur. Without the staged traffic window, the permanent account profiles and mixed inventory are still usable.

For a Render presentation, keep the local simulator connected to the hosted API. From `simulator/` on Windows, use the existing simulator token in the ignored `.env` file:

```powershell
$env:BACKEND_HTTP = "https://evconnect-api.onrender.com"
$env:BACKEND_WS = "wss://evconnect-api.onrender.com"
..\backend\.venv\Scripts\python.exe -m dotenv -f .env run --no-override -- ..\backend\.venv\Scripts\python.exe charger_sim.py --speed 60 --walkin-rate 0 --fault-rate 0
```

Station locations, hardware, availability and prices in this walkthrough are sample data. The Ather and Tata battery models use the [manufacturer catalogue](vehicle-catalogue.md). The Nexon’s 45 kW planning limit and both vehicles’ current ranges are demo assumptions. The earlier VAHAN import covers real MH12/MH14 electric motor-car counts. Scooter and three-wheeler series remain simulated until their matching official extracts are loaded.

The [nearby amenities snapshot](../backend/app/data/station_amenities.json) contains mapped places and straight-line distances from sample station coordinates. © OpenStreetMap contributors. The snapshot is available under the [Open Data Commons Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Current ratings open in Google Maps.

For the fixed-time rehearsal, run `python -m app.demo.scenario` from `backend/` using a local database connection, or run `scripts/demo.ps1` against the local Compose stack. The command builds its own disposable `_demo` database and checks the 22-minute walk-in estimate, 10-minute measured wait, Kamshet alternative and ranking change. The browser test exercises the same feedback loop with Redis and connected simulated chargers.

## Real-data backtest

Use monthly VAHAN counts for MH12 and MH14 only. Training uses observations through 2024 and holds 2025 out. The detailed public report requires a CAPTCHA before download. Keep the official report date, fuel filters, vehicle classes and provenance with the extract. A freshly seeded pilot uses synthetic registration counts until a complete source series is imported. Site validation separately needs verified opening dates. [VAHAN public report](https://analytics.parivahan.gov.in/analytics/vahanpublicreport)

For historical site validation, keep the candidate cells and their features as they were at the end of 2024. Use one H3 resolution throughout. Prepare the opening list independently with one record per verified new public fast-charging station in the same pilot geography. A location snapshot establishes that a charger existed by the snapshot date. Count an opening only with evidence of the year it started operating. [BEE charging inventory](https://beeindia.gov.in/show_content.php?lang=1&level=2&lid=67&ls_id=345)

| Input | CSV columns |
| --- | --- |
| VAHAN EV registrations | `state,district,rto_code,month,vehicle_class,count` |
| 2024 candidate cells | `h3_index,nearby_fast_chargers,traffic_index,access_index` |
| Verified 2025 openings | `station_id,opened_on,lat,lng,source` |

From `backend/` run `python -m app.demo.backtest_sites registrations.csv candidates_2024.csv openings_2025.csv --top 5`. It reports monthly forecast error against a seasonal baseline and the number and share of verified 2025 openings inside the top-ranked cells. The test measures agreement with actual siting decisions. It takes operating profitability and later charger demand as separate questions.
