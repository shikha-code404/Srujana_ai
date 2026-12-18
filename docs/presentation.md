# Pune PoC presentation

In Trip planner, plan Shivajinagar to Hinjewadi and compare C1 and C2 with the reserve guidance. In the planner, open a ranked site's Score details and choose Generate AI recommendation. The sandbox uses local calculations. Only describe a tip as AI-generated when the live dashboard labels it as an AI suggestion.

> For the current exhibition build follow the [sandbox guide](exhibition-sandbox.md). Older instructions below describe a disposable development rehearsal only. Hosted role shortcuts have been removed and test passwords must not be used for private live access.

EVConnect helps drivers find a compatible bay and lets operators and planners see demand a charger map alone would miss.

## Operator schedule

On **Live board**, choose **Timetable** to compare bays hour by hour or **List** to expand individual bays. In List, use **Now & next** to check the current session and the next driver's booked time. Switch to **Whole day** to see remaining reservations and completed sessions for each bay. Select **Show all** on a busy bay to review earlier sessions. Confirm physical clearance before releasing a bay.

## Operator station outlook

Sign in as Meera and open **Insights → Station outlook**. Point out the simulated history, compare sessions and revenue for L1 and L2, then open **Hourly percentages** to show when to keep both bays available. Both Lonavala bays have the same 60 kW DC CCS2 configuration. Compare the historical peak with tomorrow's estimate and expand **Daily revenue and demand** to show how weekdays and weekends differ.

## Saturday exhibition

For Saturday, 19 December 2026, set `EXHIBITION_DATE=2026-12-19` in the **backend** environment with `ENV=dev` or `ENV=pilot` and `SCHEDULER_ENABLED=true`. Start the API after seeding the demo database with `python -m app.seed --timetable`. Keep the API, simulator and database running. Build the web app with `NEXT_PUBLIC_DEMO_LOGIN=true` to show the role choices. Use the date of a rehearsal to test on another day.

From 9 am until 5 pm IST the API checks once a minute, including at startup. Log in as **Car driver** or **Scooter rider** at any time. Open **View QR** on Find chargers for a simulated, zero-deposit pass at a separate station. Check-in follows the usual time and physical bay checks. If a pass expires, the next refresh can stage another one. An existing booking, an edited demo vehicle, occupied bays or a recent cancellation can delay a replacement.

For a booking demonstration, open Lonavala or Deccan Gymkhana and use the earliest bookable window. The scheduler keeps those showcase bays busy when possible. Review the suggested alternative and confirm a booking. The new pass appears in My bookings. The simulator and operator see the same reservation. At 5 pm new staging stops and outstanding passes follow the normal expiry rules. Remove the date and restart the API to disable the exhibition early.
## Optional demand and reliability demonstration

After Lonavala refuses a request, use **Too far for me** when the suggested detour is unsuitable. In the planner, open **Demand & digital twin**, expand Lonavala and show the station reason, nearby checks and driver feedback. Select **Place A on map**, choose the site, then place B. Compare one CCS2 bay against three at the same location. Extra capacity helps when different drivers request overlapping slots. All results use the past seven days of pilot requests.

In operator **Insights**, open **Charger reliability**. Report and repair a simulated fault from the board and show the updated history. Use **Log service** only for completed work. Explain that the alerts follow inspection rules based on simulated events.

## Five-minute organizer walkthrough

Open **Sign in** on the homepage. In **Try a role**, look for the **Demo only** badge, select a profile, then click **Log in**. Selecting a profile only fills the two fields. Use separate browser profiles for the driver, operator and planner so each can stay signed in. For manual sign-in, the pilot password is `demo1234` for the four accounts below.

| Choose on sign-in | Account | What to show |
| --- | --- | --- |
| **Scooter rider** | `scooter@demo` | Pune map, brand matching and a busy Deccan Gymkhana booking |
| **Car driver** | `car@demo` | Pune–Mumbai corridor, CCS2 charging quote, Kamshet alternative and QR pass |
| **Operator** | `meera@demo` | Lonavala schedule and unmet requests, then the Kamshet booking |
| **Planner** | `arjun@demo` | Observed demand map, candidate details and MH12/MH14 forecast |

1. **Scooter.** Start at the red Deccan Gymkhana pin or use the station shortcut. Select the staged 30-minute window and choose **Find next best station** when it shows as full. Open Kothrud to show that the VIDA-only bay uses LECCS too, but is incompatible with the Ather. Open **Around this station** to see mapped amenities and a link to current ratings. Two-wheeler trip planning uses a driver-checked permitted distance.
2. **Car.** Open Lonavala at the staged time. Choose battery percentage and enter **30% to 65%**. The full window displays an alternative search without a deposit prompt. Follow the Kamshet suggestion and review the available bay's time, estimated cost and ₹75 test deposit, which is credited to the charging bill. Confirm and open **My bookings** to show the QR pass.
3. **Operator and planner.** Open Lonavala to show grouped unmet requests by connector and reason, the busiest requested hours and the difference between scheduled occupancy and actual charging. Switch to Kamshet to see its own booking. In the planner, open Lonavala on **Observed demand** and show the demand change. The exact rank depends on existing activity. Open the Pune forecast and point out the data provenance per vehicle class.
4. **If asked about arrival.** A driver can check in starting 15 minutes before the slot. Use **Simulate QR scan** on the website after check-in opens. An Android driver can scan the code at the assigned bay. A connected simulator is required to show meter updates. A bay can stay occupied after charging ends.

For a car trip demo, open **Trip planner** and use the default Shivajinagar to Hinjewadi trip. Enter the current charge and range, then choose **Plan trip**. Point out the arrival battery estimate, the highlighted route and its traffic source, and the two closest compatible pilot charging options when available. The cards show the recorded bay status when an opening cannot be estimated.

## Prepare before presenting

For a one-time rehearsal outside exhibition hours, run `.\.venv\Scripts\python.exe -m app.demo.showcase --traffic` from `backend/` on the pilot database shortly before the walkthrough. The command prints the first staged start time in IST. Use that time for both drivers. It adds fixture accounts and eight labelled scooter bays once, and stages synthetic bookings for Deccan and Lonavala. The sample bookings expire under the standard grace rules.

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

### Operator and planner walkthrough

Choose Operator and log in. Check the free bays, change the walk-in energy and compare the estimate with the next reservation. A request that cannot fit shows **Queue only**. Record it to see the waiting reason. A shorter request can start if it leaves five minutes before the next booking. Compare scheduled and actual use under station performance. The footer identifies the pilot bookings as simulated. Only confirm release after the vehicle leaves.

Choose Planner and log in. Open **Inspect score** for the top site, then compare **Chargers only** with **Site opportunity**. Filter by connector to inspect matching stations. The forecast covers the region. The demo includes simulated activity and the ranking is a starting point for investigation.

Select **Operator** for Lonavala or **Pune operator** for Shivajinagar. Open **Insights** to see the station outlook, expand daily revenue and demand, then compare the projected peak hour with the unmet-request breakdown. The fixture runs from December 6 to noon IST on December 19.
