// A small built-in list of Pune places, so "near me" needs no GPS and no outside geocoder.
export const PLACES: Record<string, [number, number]> = {
  Shivajinagar: [18.5308, 73.8475],
  "Pune Station": [18.5286, 73.8743],
  Swargate: [18.5018, 73.8636],
  "Deccan Gymkhana": [18.5167, 73.8415],
  Kothrud: [18.5074, 73.8077],
  Baner: [18.559, 73.7868],
  Aundh: [18.558, 73.8075],
  Wakad: [18.5975, 73.77],
  Hinjewadi: [18.5913, 73.7389],
  Pimpri: [18.6279, 73.8009],
  "Viman Nagar": [18.5679, 73.9143],
  Kharadi: [18.5515, 73.9475],
  Hadapsar: [18.5089, 73.926],
  "Koregaon Park": [18.5362, 73.894],
  Katraj: [18.4529, 73.866],
  Talegaon: [18.735, 73.675],
  Lonavala: [18.7546, 73.4062],
  Khalapur: [18.826, 73.28],
  Panvel: [18.9894, 73.1175],
};

export const DEFAULT_PLACE = "Shivajinagar";

export function findPlace(text: string): { name: string; at: [number, number] } | null {
  const wanted = text.trim().toLowerCase();
  if (!wanted) return null;
  const name = Object.keys(PLACES).find((n) => n.toLowerCase() === wanted);
  return name ? { name, at: PLACES[name] } : null;
}

// Coordinates from Pune Metro's EIA, table of vibration monitoring locations.
// https://punemetrorail.org/download/Pune%20Metro%20EIA%20Report.pdf#page=90
export const OWNER_LANDMARKS = [
  { name: "Shaniwar Wada", address: "Kasba Peth, Pune", lat: 18.51875, lng: 73.856075 },
  { name: "Aga Khan Palace", address: "Nagar Road, Pune", lat: 18.552594, lng: 73.901589 },
  {
    name: "Dagdusheth Ganpati Mandir",
    address: "Budhwar Peth, Pune",
    lat: 18.516411,
    lng: 73.856158,
  },
];
