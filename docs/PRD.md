
EVConnect is a platform that connects EV owners, charging station operators and infrastructure planners, and uses real charging activity to decide where new chargers should go. The proof of concept (PoC) covers Pune and the Pune–Mumbai highway.
Problem. Charging infrastructure is not being built where demand actually is. As a result, drivers on long trips don't know whether a charger will be free, chargers sit idle in some places while queues form in others, and new stations are sited without data.
Solution. Three modules on one backend:
1.	Analytics and infrastructure intelligence: EV sales trends, a two-year forecast, a map of existing chargers, and recommendations for new sites.
2.	EV owner app: find chargers, see live availability, reserve a slot in advance, and plan long trips.
3.	Operator dashboard: manage chargers, bookings and walk-ins, and analyse revenue and utilisation.
USP. The platform collects data that a sales forecast can't see, such as unmet bookings, waiting times, utilisation and peak-hour demand, and feeds it into site recommendations. This creates a continuous feedback loop between real demand and infrastructure planning.
Goals and non-goals
PoC goals
•	Show the full feedback loop working end to end on the Pune–Mumbai corridor: a booking that can't be served becomes unmet demand, which updates the site recommendations.
•	Build Module 1 in depth: a two-year forecast and site recommendations, validated against chargers actually built in 2025.
•	Build a working reservation flow with real booking rules (overlaps, deposits, grace periods, early use).
•	Build an operator dashboard that runs on simulated real-time charger data.
Non-goals for the PoC
•	Real charger hardware integration. Chargers are simulated behind an OCPP gateway.
•	Live payments. Razorpay runs in test mode only.
•	Coverage beyond Pune and the Pune–Mumbai highway.
•	Native mobile apps. The owner app is a mobile-friendly web app.
•	Two- and three-wheeler charging bookings. The PoC focuses on 4W fast charging, where reservations matter most.
Users
User	Module	Main need	Persona
EV owner on a long trip	Owner app	A guaranteed, compatible charger at the right time on the route	Rahul drives a 4W EV from Pune to Mumbai for work twice a month
Charging station operator	Operator dashboard	Fill chargers, handle bookings and walk-ins, see revenue	Meera runs 6 DC chargers at a highway food plaza near Lonavala
Infrastructure planner	Analytics portal	Know where to build or expand next, with evidence	Arjun plans expansion for a charging company or fuel retailer
Operators are the paying customer. Drivers bring the booking data. Planners turn that data into investment decisions.
Module 1: Analytics and infrastructure intelligence
This module is built in the most depth, because it must stand on its own before any real usage data exists.
Feature	Requirement	Priority
EV sales trends	State- and district-wise registrations by vehicle type and year, from Vahan	P0
Two-year forecast	Per district and vehicle type (2W, 3W, 4W), with a best/worst range	P0
Backtest	Train on data to 2024, compare forecast and site picks with what happened in 2025	P0
Charger map	Existing chargers on a Leaflet map, filterable by connector type and power	P0
Underserved areas	Map cells scored on forecast demand, charger gap, traffic and accessibility	P0
Site recommendations	Ranked new sites with a reason, charger type/size and estimated payback	P0
Feedback signals	Unmet bookings, wait times and utilisation from Modules 2 and 3 raise a cell's score	P0 (demo)
Highway gap finder	Stretches of the Pune–Mumbai highway with no fast charger for long distances	P1
Expansion alerts	Flags existing stations that are consistently full at peak hours	P1
Investor reports	Downloadable area or corridor report	P2
Module 2: EV owner app
The PoC builds a thin but complete search-and-book flow. Its main job in the PoC is to generate booking and unmet-demand data.
Feature	Requirement	Priority
Find chargers	Nearby and on-route stations on a map, filtered by connector type and power	P0
Live availability	Free / busy / reserved status per charger, updated over WebSockets	P0
Price and compatibility	Price per kWh and connector match shown before booking	P0
Reserve a slot	Book a 30-minute slot 1–2 hours ahead, with a deposit (test mode)	P0
Booking failure capture	If no slot is free, the request is logged as unmet demand with location and time	P0
QR check-in	Scan at the charger to start the session	P0
Cancel and reschedule	Cancel or move a booking; delay-based reschedule suggestions	P1
Trip planner	Pune–Mumbai route with suggested charging stops based on battery and range	P1
Cost and time estimate	Estimated charging time and cost for the selected charger	P1
Alternative charger	Suggests the next-best charger if the booked one fails	P1
Key user story. Rahul is driving from Pune to Mumbai. At 2:00 PM he knows he'll need to charge around 3:30 PM. He opens the app, sees a compatible DC charger near Lonavala, and reserves 3:30–4:00 PM with a small deposit.
Module 3: Operator dashboard
The PoC runs on simulated chargers that generate realistic sessions, faults and walk-ins.
Feature	Requirement	Priority
Charger management	Add chargers with connector type, power and price	P0
Live status board	Every charger's state (free, charging, reserved, faulty) in real time	P0
Booking calendar	Upcoming reservations per charger on a timeline	P0
Walk-in handling	Start a walk-in session only if it will finish before the next reservation	P0
Utilisation and revenue	Daily utilisation %, sessions, revenue, peak hours	P0
Unmet demand view	Count of failed booking requests and average wait time at this station	P0
Expansion suggestion	"Add 2 more DC chargers here" when the station is consistently full	P1
Fault alerts	Notify when a charger goes faulty and auto-move affected bookings	P1
Reservation system rules
The numbers below are starting defaults for the PoC; each is a setting the operator can change.
Rule	Behaviour	PoC default
No overlaps	A charger can't have two reservations that overlap in time	Enforced by a database constraint
Booking window	How far ahead a slot can be booked	Up to 2 hours
Deposit	Paid at booking; refunded on check-in or timely cancel	Small fixed amount (test mode)
Grace period	How late a driver can arrive before losing the slot	10 minutes
Auto-cancel	Unclaimed reservations expire after the grace period; deposit kept	On
Early use	Others may charge before a reservation only if their session is predicted to end in time	Predicted end + 5 min buffer
Reschedule	Driver can move a booking if a later slot is free; app suggests it on traffic delay	P1
Charger failure	Booking moves to the nearest compatible free charger, driver is notified	P1
Early-use prediction. Letting other drivers use a reserved charger before the slot needs a model that predicts session length from car type, starting charge and charger power. This is a small but valuable ML feature, because it keeps chargers earning money while still honouring bookings.
Demo slice: Pune to Mumbai
A 2-minute demo that proves the USP by running through all three modules:
1.	Owner app: Rahul books a 3:30–4:00 PM slot at a DC charger near Lonavala and pays a deposit.
2.	Operator dashboard: Meera sees the booking appear on her calendar in real time. A walk-in is allowed to charge at 2:45 PM because it's predicted to finish before 3:30.
3.	Owner app: a second driver tries to book 3:30 PM at the same station. All chargers are full, so the request is logged as unmet demand.
4.	Operator dashboard: the station shows full peak-hour utilisation and several failed bookings this week, and suggests adding two more chargers.
5.	Analytics portal: the Lonavala stretch rises to the top of the site recommendations, with the reason "high forecast 4W growth + repeated unmet bookings + full at peak."
The demo uses simulated chargers and drivers, generated by a script so it runs the same way every time.
Architecture and tech stack
 
EVConnect architecture · 3 apps, 6 services
All three apps share one backend. The top row of services runs live operations. The bottom row turns that activity and the sales forecast into site recommendations, which is the feedback loop.
Layer	Choice
Frontend (all three apps)	React / Next.js, Leaflet + OpenStreetMap
Backend	Python FastAPI
Real-time updates	WebSockets
Database	PostgreSQL + PostGIS
Machine learning	Python, pandas, scikit-learn, time-series forecasting
Charger integration	OCPP gateway, simulated chargers in the PoC
Payments	Razorpay (test mode in the PoC)
Data sources and data model
External data (export formats to confirm in week 1)
Data	Source	Used for
EV registrations by RTO, fuel and vehicle class	Vahan dashboard (Parivahan)	Trends, forecast
Existing charger locations	BEE EV Yatra, Open Charge Map, OpenStreetMap	Charger map, gaps, backtest
Roads, highways, places	OpenStreetMap	Traffic proxy, route planning, host sites
Grid capacity	MSEDCL, if shared	Grid headroom (optional)
Generated by the platform (simulated in the PoC)
Table	Key fields
stations	id, operator, location (PostGIS point), amenities
chargers	id, station, connector type, power kW, price per kWh, status
reservations	id, charger, driver, start, end, deposit, status (booked, checked-in, expired, cancelled)
sessions	id, charger, start, end, kWh, revenue, walk-in or booked
unmet_requests	id, location, requested time, connector, reason (all full, none compatible)
cells	H3 cell id, forecast demand, charger gap, unmet requests, score
Success metrics
Targets marked "set after backtest" are filled in once the first model run is done.
Metric	Module	Target
Forecast error on held-out last 6–12 months	1	Set after backtest
% of real 2025 chargers that fall in the model's top picks	1	Set after backtest
Double bookings in simulation	2	0
Time to book a slot (open app to confirmed)	2	Under 60 seconds
Early-use sessions that overrun a reservation	2, 3	Under 5% in simulation
Status update delay from charger to app	2, 3	Under 2 seconds
Demo slice runs end to end without manual fixes	All	Yes
Real operator or EV owner who reviews the prototype	All	At least 1 before the pitch
Timeline and team
The PoC takes about six weeks. Module 1 comes first so the core analytics are proven before the apps are built on top.
 
PoC plan · 6 weeks, 4 phases, 1 gate
If the week-2 backtest is weak, simplify the model before moving on; the rest of the plan does not depend on a perfect forecast.
Role	Owns	Main weeks
Data and ML lead	Data pipeline, forecast, backtest, site scoring, session-length model	1–2, 5
Backend lead	FastAPI services, booking rules, OCPP simulator, WebSockets, database	3–5
Frontend lead	Owner app, operator dashboard, planner map	4–5
Everyone	User interview, demo slice, pitch	6
Business model
Operators pay first; the analytics business grows as booking data builds up.
Revenue stream	Who pays	When
Operator dashboard subscription	Charging station operators	First, after the pilot
Commission per reservation	Operators (or a small booking fee to drivers)	Once bookings run on real chargers
Fleet charging and trip planning	Delivery and cab fleets	After the operator network grows
Infrastructure intelligence reports	Investors, CPOs, fuel retailers	Once unmet-demand data exists at scale
Planning software licence	Government and DISCOMs	Long term
Risks, assumptions and open questions
Risk	Impact	Mitigation
Scope: three products in one PoC	Three shallow demos instead of one convincing one	Build Module 1 deep; Modules 2 and 3 only as needed for the demo slice
Existing CPO apps already offer search and booking	"Why would drivers use this?"	Position as cross-network and operator-first; drivers are the data source, not the main customer
No access to real chargers (OCPP)	Live availability can't be shown for real	Simulated chargers behind an OCPP gateway; state this clearly in the demo
Feedback loop needs real usage data	USP can't be proven with real data in the PoC	Show it with simulated data; validate Module 1 alone with the 2025 backtest
Reserved chargers sit idle	Operators lose revenue	Early-use rule with session-length prediction; deposits for no-shows
Short EV data history	Noisy forecasts	Simple models, show ranges, publish the backtest error
Assumptions
•	4W highway charging is where reservations matter most; 2W and 3W mostly charge at home or swap batteries.
•	Operators will share charger data in exchange for a free dashboard during the pilot.
Open questions for the review session
•	☐ Do they want the full three-module vision, or a deep focus on one module?
•	☐ What is the timeline, and what does "moving ahead" mean (internship, PoC, mentorship)?
•	☐ Can they introduce us to a charging operator for data or a pilot?
•	☐ Is a simulated-charger demo acceptable for the PoC review?
