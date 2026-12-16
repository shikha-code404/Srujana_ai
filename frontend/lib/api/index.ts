import type { components } from "./schema";

export { api, ApiError, unwrap } from "./client";

// Aliases only: every shape comes from the generated schema.
type Schemas = components["schemas"];
export type User = Schemas["UserOut"];
export type Role = Schemas["Role"];
export type Connector = Schemas["Connector"];
export type ChargerStatus = Schemas["ChargerStatus"];
export type ReservationStatus = Schemas["ReservationStatus"];
export type UnmetReason = Schemas["UnmetReason"];
export type StationSummary = Schemas["StationSummary"];
export type PlaceMatch = Schemas["PlaceMatch"];
export type StationDetail = Schemas["StationDetail"];
export type Charger = Schemas["ChargerOut"];
export type Rules = Schemas["RulesOut"];
export type Reservation = Schemas["ReservationOut"];
export type BookingResult = Schemas["BookingResult"];
export type Dashboard = Schemas["DashboardOut"];
export type BoardCharger = Schemas["BoardCharger"];
export type OperatorStation = Schemas["OperatorStationOut"];
export type WalkInResult = Schemas["WalkInOut"];
export type ForecastSeries = Schemas["ForecastSeries"];
export type PlannerStation = Schemas["PlannerStation"];
export type SiteRecommendation = Schemas["SiteRecommendation"];
