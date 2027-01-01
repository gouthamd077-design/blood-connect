import { haversineKm } from "@/lib/domain/blood";
import type {
  BloodComponent,
  BloodGroup,
  ComponentStockMap,
  GeoPoint,
  PublicDonorResult,
} from "@/lib/types";

export const DEMO_MANDYA_CENTER: GeoPoint = { lat: 12.5218, lng: 76.8951 };

function offsetPoint(origin: GeoPoint, distanceKm: number, bearingDeg: number): GeoPoint {
  const rad = (bearingDeg * Math.PI) / 180;
  const dLat = (distanceKm / 111.32) * Math.cos(rad);
  const dLng =
    (distanceKm / (111.32 * Math.max(0.2, Math.cos((origin.lat * Math.PI) / 180)))) *
    Math.sin(rad);
  return {
    lat: Number((origin.lat + dLat).toFixed(5)),
    lng: Number((origin.lng + dLng).toFixed(5)),
  };
}

export interface DemoCentreResult {
  id: string;
  name: string;
  type: "blood_bank" | "hospital";
  locality: string;
  address: string;
  distanceKm: number;
  location: GeoPoint;
  demoPhone: string;
  lastUpdatedAt: string;
  componentStocksByGroup: Partial<Record<BloodGroup, ComponentStockMap>>;
  isDemoData: true;
}

export interface DemoDataset {
  center: GeoPoint;
  centerLabel: string;
  donors: PublicDonorResult[];
  bloodBanks: DemoCentreResult[];
  hospitals: DemoCentreResult[];
}

/**
 * Generates an isolated, clearly labelled fictional Demo dataset around `center`.
 * STRICT REQUIREMENT: Exactly 5 B+ donors exist at real Haversine distances:
 *   - Rahul K   = 1.5 km  (inside 2 km)
 *   - Sneha M   = 4.0 km  (inside 5 km)
 *   - Karthik R = 8.0 km  (inside 10 km & 15 km)
 *   - Ananya S  = 18.0 km (inside 25 km)
 *   - Manoj P   = 32.0 km (inside 50 km)
 * ZERO other B+ donors are included so radius test assertions are exact:
 *   2 km = 1, 5 km = 2, 10 km = 3, 15 km = 3, 25 km = 4, 50 km = 5.
 */
export function buildFindBloodDemoDataset(
  center: GeoPoint = DEMO_MANDYA_CENTER,
  centerLabel = "Mandya, Karnataka (Demo Centre)",
  now: Date = new Date()
): DemoDataset {
  const baseMs = now.getTime();
  const daysAgo = (d: number) => new Date(baseMs - d * 86_400_000).toISOString();
  const minsAgo = (m: number) => new Date(baseMs - m * 60_000).toISOString();

  // EXACT 5 B+ test donors — no other B+ donors anywhere in the dataset!
  const bPosSpecs = [
    { name: "Rahul K", dist: 1.5, bearing: 35, locality: "Mandya City (Demo)", days: 0, pref: "Whole Blood / PRBC" },
    { name: "Sneha M", dist: 4.0, bearing: 145, locality: "Mandya Outskirts (Demo)", days: 1, pref: "Whole Blood" },
    { name: "Karthik R", dist: 8.0, bearing: 25, locality: "Holalu Area (Demo)", days: 2, pref: "PRBC / Platelets" },
    { name: "Ananya S", dist: 18.0, bearing: 65, locality: "Maddur Area (Demo)", days: 1, pref: "Whole Blood / FFP" },
    { name: "Manoj P", dist: 32.0, bearing: 235, locality: "Srirangapatna–Mysuru Belt (Demo)", days: 3, pref: "Whole Blood" },
  ] as const;

  const otherSpecs: Array<{
    name: string;
    group: Exclude<BloodGroup, "B+">;
    dist: number;
    bearing: number;
    locality: string;
    days: number;
    state: PublicDonorResult["availabilityState"];
    pref: string;
  }> = [
    { name: "Rahul Gowda", group: "A+", dist: 1.8, bearing: 110, locality: "Subhash Nagar (Demo)", days: 0, state: "available_now", pref: "Whole Blood / PRBC" },
    { name: "Kiran Kumar", group: "A+", dist: 4.2, bearing: 210, locality: "Ashok Nagar (Demo)", days: 1, state: "available_now", pref: "PRBC" },
    { name: "Darshan M", group: "A+", dist: 9.1, bearing: 300, locality: "Tubina Kere (Demo)", days: 9, state: "confirmation_required", pref: "Whole Blood" },
    { name: "Naveen Kumar", group: "A+", dist: 19.5, bearing: 70, locality: "Maddur (Demo)", days: 2, state: "available_now", pref: "RDP" },
    { name: "Harsha N", group: "A-", dist: 3.1, bearing: 85, locality: "V.V. Road (Demo)", days: 1, state: "available_now", pref: "Whole Blood" },
    { name: "Kavya R", group: "A-", dist: 12.4, bearing: 175, locality: "Guthalu (Demo)", days: 2, state: "available_now", pref: "PRBC" },
    { name: "Sandeep K", group: "B-", dist: 4.6, bearing: 260, locality: "PES Road (Demo)", days: 1, state: "available_now", pref: "Whole Blood" },
    { name: "Meghana B", group: "B-", dist: 14.0, bearing: 330, locality: "Induvalu (Demo)", days: 10, state: "confirmation_required", pref: "FFP" },
    { name: "Abhishek R", group: "O+", dist: 1.6, bearing: 315, locality: "Mandya Central (Demo)", days: 0, state: "available_now", pref: "Whole Blood / PRBC" },
    { name: "Nandini K", group: "O+", dist: 6.4, bearing: 40, locality: "Holalu (Demo)", days: 1, state: "available_now", pref: "PRBC" },
    { name: "Varun Gowda", group: "O+", dist: 21.0, bearing: 250, locality: "Pandavapura (Demo)", days: 2, state: "unavailable", pref: "Whole Blood" },
    { name: "Chethan S", group: "O-", dist: 2.8, bearing: 195, locality: "Mandya West (Demo)", days: 1, state: "available_now", pref: "PRBC / Emergency" },
    { name: "Priya R", group: "O-", dist: 11.2, bearing: 15, locality: "Keragodu (Demo)", days: 2, state: "available_now", pref: "Whole Blood" },
    { name: "Rohit M", group: "AB+", dist: 3.4, bearing: 55, locality: "Mandya East (Demo)", days: 1, state: "available_now", pref: "FFP / SDP" },
    { name: "Bhavana S", group: "AB+", dist: 16.2, bearing: 280, locality: "Srirangapatna (Demo)", days: 2, state: "available_now", pref: "FFP" },
    { name: "Yashwanth K", group: "AB-", dist: 7.5, bearing: 130, locality: "Mandya South (Demo)", days: 1, state: "available_now", pref: "FFP / Cryoprecipitate" },
  ];

  const donors: PublicDonorResult[] = [
    ...bPosSpecs.map((s, idx) => {
      const approxLocation = offsetPoint(center, s.dist, s.bearing);
      return {
        id: `demo_bpos_${idx + 1}`,
        displayName: s.name,
        bloodGroup: "B+" as BloodGroup,
        locality: s.locality,
        approxLocation,
        distanceKm: Number(haversineKm(center, approxLocation).toFixed(1)),
        availabilityState: "available_now" as const,
        lastConfirmedAt: daysAgo(s.days),
        donationPreference: s.pref,
        lastDonationDate: daysAgo(125 + idx * 14).slice(0, 10),
        isDemoData: true,
        demoPhone: `+91 90000 0010${idx + 1} (Demo)`,
      };
    }),
    ...otherSpecs.map((s, idx) => {
      const approxLocation = offsetPoint(center, s.dist, s.bearing);
      return {
        id: `demo_other_${idx + 1}`,
        displayName: s.name,
        bloodGroup: s.group,
        locality: s.locality,
        approxLocation,
        distanceKm: Number(haversineKm(center, approxLocation).toFixed(1)),
        availabilityState: s.state,
        lastConfirmedAt: daysAgo(s.days),
        donationPreference: s.pref,
        lastDonationDate: daysAgo(130 + idx * 7).slice(0, 10),
        isDemoData: true,
        demoPhone: `+91 90000 002${String(idx + 1).padStart(2, "0")} (Demo)`,
      };
    }),
  ].sort((a, b) => a.distanceKm - b.distanceKm);

  const sampleStock = (
    bPos: Partial<Record<BloodComponent, number>>,
    mult = 1
  ): Partial<Record<BloodGroup, ComponentStockMap>> => {
    const scale = (n: number) => Math.max(0, Math.round(n * mult));
    const gen = (w: number, p: number, f: number, r: number, s: number, c: number): ComponentStockMap => ({
      whole_blood: scale(w),
      prbc: scale(p),
      ffp: scale(f),
      rdp: scale(r),
      sdp: scale(s),
      cryoprecipitate: scale(c),
    });
    return {
      "B+": bPos,
      "A+": gen(2, 4, 2, 1, 1, 1),
      "A-": gen(1, 1, 1, 0, 0, 0),
      "B-": gen(1, 2, 1, 0, 0, 0),
      "O+": gen(3, 5, 3, 2, 1, 1),
      "O-": gen(1, 2, 1, 0, 0, 0),
      "AB+": gen(1, 2, 3, 1, 1, 1),
      "AB-": gen(0, 1, 1, 0, 0, 0),
    };
  };

  const bankSpecs = [
    { id: "demo_bb_1", name: "Central Demo Blood Bank", dist: 1.2, bearing: 20, addr: "Main Road (Demo Data)", mins: 10, bPos: { whole_blood: 0, prbc: 5, ffp: 3, rdp: 2, sdp: 1, cryoprecipitate: 2 } },
    { id: "demo_bb_2", name: "District Community Demo Blood Centre", dist: 3.6, bearing: 250, addr: "Hospital Circle (Demo Data)", mins: 25, bPos: { whole_blood: 2, prbc: 3, ffp: 1, rdp: 0, sdp: 1, cryoprecipitate: 0 } },
    { id: "demo_bb_3", name: "Cauvery Demo Blood Bank", dist: 9.4, bearing: 100, addr: "Ring Road (Demo Data)", mins: 45, bPos: { whole_blood: 1, prbc: 2, ffp: 2, rdp: 1, sdp: 0, cryoprecipitate: 1 } },
    { id: "demo_bb_4", name: "Maddur Demo Blood Centre", dist: 17.5, bearing: 62, addr: "BM Road, Maddur (Demo Data)", mins: 80, bPos: { whole_blood: 0, prbc: 0, ffp: 0, rdp: 0, sdp: 0, cryoprecipitate: 0 } },
    { id: "demo_bb_5", name: "Regional Highway Demo Blood Bank", dist: 34.0, bearing: 225, addr: "SH-17 Junction (Demo Data)", mins: 120, bPos: { whole_blood: 4, prbc: 6, ffp: 4, rdp: 3, sdp: 2, cryoprecipitate: 2 } },
  ];

  const bloodBanks: DemoCentreResult[] = bankSpecs.map((b, i) => {
    const location = offsetPoint(center, b.dist, b.bearing);
    return {
      id: b.id,
      name: b.name,
      type: "blood_bank",
      locality: b.addr,
      address: b.addr,
      distanceKm: Number(haversineKm(center, location).toFixed(1)),
      location,
      demoPhone: `+91 8232 000 30${i + 1} (Demo)`,
      lastUpdatedAt: minsAgo(b.mins),
      componentStocksByGroup: sampleStock(b.bPos, b.dist > 15 && b.dist < 20 ? 0 : 1),
      isDemoData: true,
    };
  });

  const hospSpecs = [
    { id: "demo_hosp_1", name: "Demo General Hospital", dist: 0.9, bearing: 300, addr: "Subhash Nagar (Demo Data)", mins: 15 },
    { id: "demo_hosp_2", name: "Demo Teaching Hospital", dist: 2.6, bearing: 170, addr: "College Road (Demo Data)", mins: 30 },
    { id: "demo_hosp_3", name: "Demo Multi-Speciality Hospital", dist: 7.2, bearing: 320, addr: "Outer Bypass (Demo Data)", mins: 50 },
    { id: "demo_hosp_4", name: "Maddur Demo Taluk Hospital", dist: 18.8, bearing: 66, addr: "Maddur Town (Demo Data)", mins: 90 },
    { id: "demo_hosp_5", name: "Regional Trauma Demo Hospital", dist: 36.5, bearing: 240, addr: "Highway Medical Zone (Demo Data)", mins: 140 },
  ];

  const hospitals: DemoCentreResult[] = hospSpecs.map((h, i) => {
    const location = offsetPoint(center, h.dist, h.bearing);
    return {
      id: h.id,
      name: h.name,
      type: "hospital",
      locality: h.addr,
      address: h.addr,
      distanceKm: Number(haversineKm(center, location).toFixed(1)),
      location,
      demoPhone: `+91 8232 000 40${i + 1} (Demo)`,
      lastUpdatedAt: minsAgo(h.mins),
      componentStocksByGroup: sampleStock(
        { whole_blood: 1, prbc: 3, ffp: 2, rdp: 1, sdp: 0, cryoprecipitate: 0 },
        1
      ),
      isDemoData: true,
    };
  });

  return {
    center,
    centerLabel,
    donors,
    bloodBanks,
    hospitals,
  };
}
