# Manufacturer vehicle references

Checked 6 December 2026. The versioned [catalogue](../backend/app/data/vehicle_catalogue.json) is served by `GET /api/v1/auth/vehicle-catalogue`, including during registration. References are curated and do not update silently from live websites.

| Manufacturer | Model and battery editions | Reference |
| --- | --- | --- |
| Ather | 450S 2.9/3.5 kWh, 450X 2.9/3.5 kWh, 450 Apex 3.5 kWh | [Current India specification](https://www.atherenergy.com/450/specifications), [LECCS interoperability](https://media.atherenergy.com/Press-Release-Jan-08-2026.pdf) |
| Hero VIDA | VX2 Go 2.2 kWh, VX2 Plus 3.4 kWh | [Manufacturer specification sheet](https://beta.vidaworld.com/content/dam/vida2-0/vida-vx2/desktop/brochure/VX2_Spec_Sheet.pdf), [LECCS interoperability](https://media.atherenergy.com/Press-Release-Jan-08-2026.pdf) |
| MG | Comet EV 17.3 kWh with 3.3 or 7.4 kW AC charging | [India specifications](https://www.mgmotor.co.in/vehicles/comet-ev-electric-car-in-india/specifications) |
| Tata | Tiago.ev MR 19.2 kWh and LR 24 kWh, 2025 brochure edition | [Brochure](https://ev.tatamotors.com/content/dam/tml/ev/products/tiago/year-2025/ev/promoting-vc/brochure/tigao-ev-brochure.pdf), [Battery/range reference](https://prod-ev.tatamotors.com/support.html) |
| Tata | Nexon.ev MR 30 kWh and 45 kWh, year-2024 brochure edition | [MR/45 brochure](https://ev.tatamotors.com/content/dam/tml/ev/products/nexon/year-2024/ev/promoting-vc/brochure/nexon-ev-mr-and-45-brochure.pdf) |

Choose the exact battery and charging edition, then verify manufacture year and trim against the vehicle manual. Catalogue editions do not establish a production-year interval. Older Ather 3.7 kWh models and newer Tiago editions require their own entries or manual confirmation. Other vehicles remain supported through manual entry.

The catalogue stores the manufacturer's stated/installed battery capacity with its basis. Sources that omit usable capacity do not become a usable-capacity claim. Published IDC/MIDC range is shown with its test basis and is never copied into current driving range. Measured battery health and its date remain separate. Capacity and charging estimates can be corrected by the driver after checking the exact vehicle.

Manufacturer motor output, portable charger output, charging speed in km/min and the rating of a DC station used for a charge-time test do not establish the vehicle's maximum DC input. Consequently DC limits are currently unknown for these entries. Confirm a vehicle limit from an appropriate manual or use a duration-only reservation. MG AC variants and the documented Tata 7.2 kW AC option are prefilled separately. Network access and declared 2W brand/model support are still checked at booking.

Charging estimates use the lower of confirmed vehicle and station power, a 20% time allowance, a ten-minute return buffer and 15-minute reservation alignment. Estimated cost uses requested battery energy plus a 10% grid-energy allowance. Actual metering can differ with SOC, temperature, charger condition and taper. The test deposit is separate, and no real payment is collected by the mock flow.

Route search considers a spatially filtered corridor up to 12 km from the road geometry, at most 24 stations, and at most 240 search states. It uses directed road distances, progressive route order and several charge targets. Results are useful PoC estimates without a global-optimality guarantee. Unknown bay release, power or capacity prevents a confirmed charging itinerary. Live traffic, road restrictions for 2W automatic routing and future physical availability remain outside these estimates.
