import rawData from "./data/ogd-blood-banks.json";

export interface OgdSourceMeta {
  name: string;
  snapshotDate: string;
  sourceFile: string;
  livePortalUrl: string;
  rawRowCount: number;
  duplicatesDropped: number;
  badCoordsDropped: number;
  kaCoordMismatchesReplacedWithApprox: number;
  retainedCount: number;
  statesCount: number;
  exactGpsCount: number;
  districtApproxCount: number;
  missingGpsCount: number;
}

export interface OgdStateCount {
  name: string;
  count: number;
}

export interface OgdBloodBankEntry {
  id: string;
  state: string;
  district: string;
  city: string;
  name: string;
  address: string;
  pincode: string;
  phone: string;
  helpline: string;
  email: string;
  website: string;
  category: string;
  type: "blood_bank" | "hospital";
  hours: string;
  lat: number | null;
  lng: number | null;
  locationPrecision: "source" | "district_approx" | "none";
}

interface OgdDatasetPayload {
  sourceMeta: OgdSourceMeta;
  states: OgdStateCount[];
  centres: OgdBloodBankEntry[];
}

const DATASET = rawData as OgdDatasetPayload;

export const OGD_SOURCE_META: OgdSourceMeta = DATASET.sourceMeta;
export const OGD_STATES: OgdStateCount[] = DATASET.states;

const STATE_BY_LOWER = new Map<string, string>(
  DATASET.states.map((s) => [s.name.toLowerCase(), s.name])
);

export function findOgdStateByName(input: string): string | null {
  const norm = input.trim().toLowerCase();
  if (!norm) return null;
  if (norm === "all" || norm === "all states") return null;
  return STATE_BY_LOWER.get(norm) ?? null;
}

export function listOgdCentres(filter?: {
  state?: string | null;
  district?: string | null;
  category?: "blood_bank" | "hospital" | null;
  requireCoordinates?: boolean;
}): OgdBloodBankEntry[] {
  const stateNorm = filter?.state ? filter.state.trim().toLowerCase() : null;
  const distNorm = filter?.district ? filter.district.trim().toLowerCase() : null;
  const cat = filter?.category ?? null;
  const requireCoords = filter?.requireCoordinates ?? false;

  if (!stateNorm && !distNorm && !cat && !requireCoords) {
    return DATASET.centres;
  }

  return DATASET.centres.filter((c) => {
    if (stateNorm && c.state.toLowerCase() !== stateNorm) return false;
    if (distNorm && c.district.toLowerCase() !== distNorm) return false;
    if (cat && c.type !== cat) return false;
    if (requireCoords && (c.lat === null || c.lng === null)) return false;
    return true;
  });
}

export function listOgdDistrictsForState(
  stateName: string
): Array<{ name: string; count: number }> {
  const norm = stateName.trim().toLowerCase();
  const counts = new Map<string, number>();
  for (const c of DATASET.centres) {
    if (c.state.toLowerCase() !== norm) continue;
    counts.set(c.district, (counts.get(c.district) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function formatOgdAddress(entry: OgdBloodBankEntry): string {
  const parts: string[] = [];
  if (entry.address) parts.push(entry.address);
  if (entry.city && !entry.address.toLowerCase().includes(entry.city.toLowerCase())) {
    parts.push(entry.city);
  }
  if (entry.pincode) parts.push(entry.pincode);
  if (parts.length > 0) return parts.join(", ");
  return `${entry.district}, ${entry.state}`;
}

export function formatOgdPhone(entry: OgdBloodBankEntry): string {
  if (entry.phone) return entry.phone;
  if (entry.helpline) return entry.helpline;
  return "";
}

/**
 * Rough geographic centre of each Indian State/UT for map viewport focusing
 * when a user selects a state without providing exact coordinates.
 */
export const INDIA_STATE_CENTERS: Record<string, { lat: number; lng: number }> = {
  "Andaman and Nicobar Islands": { lat: 11.6234, lng: 92.7265 },
  "Andhra Pradesh": { lat: 15.9129, lng: 79.74 },
  "Arunachal Pradesh": { lat: 27.0844, lng: 93.6053 },
  Assam: { lat: 26.2006, lng: 92.9376 },
  Bihar: { lat: 25.0961, lng: 85.3131 },
  Chandigarh: { lat: 30.7333, lng: 76.7794 },
  Chhattisgarh: { lat: 21.2787, lng: 81.8661 },
  "Dadra and Nagar Haveli": { lat: 20.1809, lng: 73.0169 },
  "Daman and Diu": { lat: 20.4283, lng: 72.8397 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Goa: { lat: 15.2993, lng: 74.124 },
  Gujarat: { lat: 22.2587, lng: 71.1924 },
  Haryana: { lat: 29.0588, lng: 76.0856 },
  "Himachal Pradesh": { lat: 31.1048, lng: 77.1734 },
  "Jammu and Kashmir": { lat: 33.7782, lng: 76.5762 },
  Jharkhand: { lat: 23.6102, lng: 85.2799 },
  Karnataka: { lat: 13.5, lng: 76.4 },
  Kerala: { lat: 10.8505, lng: 76.2711 },
  Lakshadweep: { lat: 10.5667, lng: 72.6417 },
  "Madhya Pradesh": { lat: 22.9734, lng: 78.6569 },
  Maharashtra: { lat: 19.7515, lng: 75.7139 },
  Manipur: { lat: 24.6637, lng: 93.9063 },
  Meghalaya: { lat: 25.467, lng: 91.3662 },
  Mizoram: { lat: 23.1645, lng: 92.9376 },
  Nagaland: { lat: 26.1584, lng: 94.5624 },
  Odisha: { lat: 20.9517, lng: 85.0985 },
  Puducherry: { lat: 11.9416, lng: 79.8083 },
  Punjab: { lat: 31.1471, lng: 75.3412 },
  Rajasthan: { lat: 27.0238, lng: 74.2179 },
  Sikkim: { lat: 27.533, lng: 88.5122 },
  "Tamil Nadu": { lat: 11.1271, lng: 78.6569 },
  Telangana: { lat: 18.1124, lng: 79.0193 },
  Tripura: { lat: 23.9408, lng: 91.9882 },
  "Uttar Pradesh": { lat: 26.8467, lng: 80.9462 },
  Uttarakhand: { lat: 30.0668, lng: 79.0193 },
  "West Bengal": { lat: 22.9868, lng: 87.855 },
};

/**
 * Compute a representative centre point for a state from its centres that have
 * valid source GPS coordinates, falling back to `INDIA_STATE_CENTERS`.
 */
export function getCenterForOgdState(
  stateName: string
): { lat: number; lng: number } | null {
  const known = INDIA_STATE_CENTERS[stateName];
  if (known) return known;
  const withCoords = listOgdCentres({ state: stateName, requireCoordinates: true });
  if (withCoords.length === 0) return null;
  const avgLat = withCoords.reduce((acc, c) => acc + c.lat!, 0) / withCoords.length;
  const avgLng = withCoords.reduce((acc, c) => acc + c.lng!, 0) / withCoords.length;
  return { lat: Number(avgLat.toFixed(4)), lng: Number(avgLng.toFixed(4)) };
}
