# Pune PoC presentation

EVConnect records demand that charger maps cannot see. A refused reservation and a measured walk-in wait change which site the planner recommends for expansion.

## Live walkthrough

1. Start a freshly seeded local stack with the commands in the README. Verify the health endpoint and open three separate browser sessions for the driver, operator and planner. Use the demo accounts only in the isolated demo environment.
2. Open **Planner portal** as Arjun. Show the two-year Pune forecast and Talegaon leading the seeded site rankings. Registration history covers the MH12 and MH14 pilot scope. The seeded forecast and map inputs are simulated.
3. Open Lonavala as Meera. As Rahul, reserve the furthest available CCS2 slot. Show it arriving on Meera's timeline. Reserve the same slot as Imran to fill the second charger.
4. As Meera, record a 20 kWh CCS2 walk-in arrival, then start the walk-in from the queue. Show the measured wait and planned finish before the first reservation. The fixed-time scenario below demonstrates a ten-minute wait consistently.
5. As Sneha, try the same slot and a second overlapping time. Show the suggested Khalapur stop, the two unmet requests and the expansion alert on Meera's dashboard. Show Lonavala move to the top of Arjun's rankings.
6. If asked about onboarding, add `L3` after the ranking demo. The simulator discovers it automatically and marks it free. Adding it earlier changes capacity for the booking story.

For the fixed-time rehearsal, run `python -m app.demo.scenario` from `backend/` using a local database connection, or run `scripts/demo.ps1` against the local Compose stack. The command builds its own disposable `_demo` database and checks the 22-minute walk-in estimate, 10-minute measured wait, Khalapur alternative and ranking change. The browser test exercises the same feedback loop with Redis and connected simulated chargers.

## Real-data backtest

Use monthly VAHAN counts for MH12 and MH14 only. Training uses observations through 2024 and holds 2025 out. The detailed public report requires a CAPTCHA before download. Keep the official report date, fuel filters, vehicle classes and provenance with the extract. A freshly seeded pilot uses synthetic registration counts until a complete source series is imported. Site validation separately needs verified opening dates. [VAHAN public report](https://analytics.parivahan.gov.in/analytics/vahanpublicreport)

For historical site validation, keep the candidate cells and their features as they were at the end of 2024. Use one H3 resolution throughout. Prepare the opening list independently with one record per verified new public fast-charging station in the same pilot geography. A location snapshot establishes that a charger existed by the snapshot date. Count an opening only with evidence of the year it started operating. [BEE charging inventory](https://beeindia.gov.in/show_content.php?lang=1&level=2&lid=67&ls_id=345)

| Input | CSV columns |
| --- | --- |
| VAHAN EV registrations | `state,district,rto_code,month,vehicle_class,count` |
| 2024 candidate cells | `h3_index,nearby_fast_chargers,traffic_index,access_index` |
| Verified 2025 openings | `station_id,opened_on,lat,lng,source` |

From `backend/` run `python -m app.demo.backtest_sites registrations.csv candidates_2024.csv openings_2025.csv --top 5`. It reports monthly forecast error against a seasonal baseline and the number and share of verified 2025 openings inside the top-ranked cells. The test measures agreement with actual siting decisions. It takes operating profitability and later charger demand as separate questions.
