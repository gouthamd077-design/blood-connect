import type { BloodComponent, BloodGroup, GeoPoint } from "../types";

export const BLOOD_GROUPS: BloodGroup[] = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
];

/** Display blood groups with typographic minus sign for calm reading */
export function formatBloodGroup(group: BloodGroup): string {
  return group.replace("-", "−");
}

export function normalizeBloodGroup(input: string): BloodGroup | null {
  const cleaned = input.trim().toUpperCase().replace("−", "-");
  return BLOOD_GROUPS.includes(cleaned as BloodGroup)
    ? (cleaned as BloodGroup)
    : null;
}

/**
 * Safely decodes a blood group from URL query strings where an unencoded `+`
 * gets turned into a trailing space by `URLSearchParams` (e.g. `?group=A+` -> `"A "`).
 * Never guesses `+` when no sign/space was present (e.g. bare `"A"` returns `null`).
 */
export function decodeBloodGroupParam(raw: string | null | undefined): BloodGroup | null {
  if (!raw) return null;
  const upper = raw.toUpperCase().replace("−", "-");
  const restored = /^(A|B|O|AB) $/.test(upper) ? `${upper.trim()}+` : upper.trim();
  return normalizeBloodGroup(restored);
}

export function bloodGroupKey(group: BloodGroup): string {
  return group.replace("+", "_pos").replace("-", "_neg");
}

/**
 * Standard Red Blood Cell (RBC) compatibility reference.
 * Requires authorized blood centre medical officer approval before live clinical use.
 * Maps recipient group -> compatible donor groups.
 */
export const RBC_COMPATIBLE_DONORS: Record<BloodGroup, BloodGroup[]> = {
  "O-": ["O-"],
  "O+": ["O-", "O+"],
  "A-": ["O-", "A-"],
  "A+": ["O-", "O+", "A-", "A+"],
  "B-": ["O-", "B-"],
  "B+": ["O-", "O+", "B-", "B+"],
  "AB-": ["O-", "A-", "B-", "AB-"],
  "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
};

export function isRbcCompatible(
  donorGroup: BloodGroup,
  recipientGroup: BloodGroup
): boolean {
  return RBC_COMPATIBLE_DONORS[recipientGroup].includes(donorGroup);
}

/**
 * Standard ABO plasma compatibility reference (REVERSE of RBC compatibility).
 * AB plasma is universally compatible for ABO; O plasma is restricted to O recipients.
 * Final compatibility and RhD policy MUST always be confirmed by the hospital blood centre.
 */
export const PLASMA_COMPATIBLE_DONORS: Record<BloodGroup, BloodGroup[]> = {
  "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
  "O+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
  "A-": ["A-", "A+", "AB-", "AB+"],
  "A+": ["A-", "A+", "AB-", "AB+"],
  "B-": ["B-", "B+", "AB-", "AB+"],
  "B+": ["B-", "B+", "AB-", "AB+"],
  "AB-": ["AB-", "AB+"],
  "AB+": ["AB-", "AB+"],
};

export interface BloodComponentMeta {
  id: BloodComponent;
  label: string;
  shortLabel: string;
  description: string;
  compatibilityRule: string;
  storageNote: string;
  fluidColor: string;
  fluidSoftBg: string;
  requiresHospitalConfirmation?: boolean;
}

export const BLOOD_COMPONENTS: BloodComponentMeta[] = [
  {
    id: "whole_blood",
    label: "Whole Blood",
    shortLabel: "Whole Blood",
    description: "Unseparated blood containing red cells, plasma, and platelets together.",
    compatibilityRule: "ABO & RhD group-specific preferred (hospital crossmatch required).",
    storageNote: "2–6 °C",
    fluidColor: "#C8102E",
    fluidSoftBg: "#FFF1F2",
  },
  {
    id: "prbc",
    label: "Packed Red Blood Cells (PRBC)",
    shortLabel: "PRBC",
    description: "Concentrated red cells that carry oxygen — used for anaemia, surgery, or trauma.",
    compatibilityRule: "RBC ABO/Rh compatibility; final crossmatch required by the blood centre.",
    storageNote: "2–6 °C",
    fluidColor: "#9F1239",
    fluidSoftBg: "#FFE4E6",
  },
  {
    id: "ffp",
    label: "Fresh Frozen Plasma (FFP)",
    shortLabel: "FFP",
    description: "Frozen liquid part of blood rich in clotting proteins for bleeding or liver conditions.",
    compatibilityRule: "Reverse ABO plasma compatibility (hospital blood centre confirms).",
    storageNote: "≤ −18 °C",
    fluidColor: "#CA8A04",
    fluidSoftBg: "#FEF9C3",
  },
  {
    id: "rdp",
    label: "Random Donor Platelets (RDP)",
    shortLabel: "RDP",
    description: "Platelets separated from a regular whole-blood donation to help blood clot.",
    compatibilityRule: "Hospital blood centre confirms ABO/Rh platelet pooling & compatibility.",
    storageNote: "20–24 °C (agitated)",
    fluidColor: "#D97706",
    fluidSoftBg: "#FEF3C7",
  },
  {
    id: "sdp",
    label: "Single Donor Platelets (SDP)",
    shortLabel: "SDP",
    description: "Higher-dose platelets collected from one donor using a special machine (apheresis).",
    compatibilityRule: "Apheresis donor suitability & compatibility must be confirmed by medical staff.",
    storageNote: "20–24 °C (agitated)",
    fluidColor: "#B45309",
    fluidSoftBg: "#FDE68A",
  },
  {
    id: "cryoprecipitate",
    label: "Cryoprecipitate",
    shortLabel: "Cryo",
    description: "Concentrated plasma proteins that help form clots in specific bleeding emergencies.",
    compatibilityRule: "Plasma ABO rules apply where applicable; hospital blood centre confirms.",
    storageNote: "≤ −18 °C",
    fluidColor: "#EA580C",
    fluidSoftBg: "#FFEDD5",
  },
  {
    id: "other",
    label: "Other / Confirm with Hospital",
    shortLabel: "Other / Confirm",
    description: "Specialized product or unsure of the exact component on the hospital prescription.",
    compatibilityRule: "Matching pauses until the hospital confirms exact product & blood group.",
    storageNote: "Confirmed by hospital",
    fluidColor: "#475569",
    fluidSoftBg: "#F1F5F9",
    requiresHospitalConfirmation: true,
  },
];

export function getBloodComponentLabel(component?: BloodComponent | null, other?: string): string {
  if (!component) return "Whole Blood";
  if (component === "platelets") return "Platelets (Legacy — confirm RDP/SDP)";
  if (component === "not_sure") return "Confirm with Hospital";
  if (component === "other" && other?.trim()) return other.trim();
  return BLOOD_COMPONENTS.find((c) => c.id === component)?.label ?? component;
}

/**
 * Component-aware preliminary donor compatibility check.
 * NEVER uses RBC logic for FFP/cryoprecipitate/platelets or auto-matches unconfirmed products.
 * Final compatibility and crossmatching ALWAYS happen at the hospital blood centre.
 */
export function isComponentCompatible(
  donorGroup: BloodGroup,
  recipientGroup: BloodGroup,
  component: BloodComponent = "prbc"
): boolean {
  switch (component) {
    case "prbc":
      return isRbcCompatible(donorGroup, recipientGroup);
    case "whole_blood":
      // Whole blood contains both RBCs and plasma — strict ABO & RhD match preferred
      return donorGroup === recipientGroup;
    case "ffp":
    case "cryoprecipitate":
      return PLASMA_COMPATIBLE_DONORS[recipientGroup].includes(donorGroup);
    case "platelets":
    case "rdp":
    case "sdp":
      // Preliminary ABO plasma-compatible screen; hospital confirms exact apheresis/RDP policy
      return PLASMA_COMPATIBLE_DONORS[recipientGroup].includes(donorGroup);
    case "other":
    case "not_sure":
      return false;
  }
}

/** Mandya, Karnataka pilot centre coordinates */
export const MANDYA_CENTER: GeoPoint = {
  lat: 12.5218,
  lng: 76.8951,
};

export const MANDYA_LOCALITIES: Array<{
  name: string;
  labelKn: string;
  lat: number;
  lng: number;
}> = [
  { name: "Mandya City", labelKn: "ಮಂಡ್ಯ ನಗರ", lat: 12.5218, lng: 76.8951 },
  { name: "PES College Road", labelKn: "ಪಿ.ಇ.ಎಸ್ ಕಾಲೇಜು ರಸ್ತೆ", lat: 12.5276, lng: 76.8857 },
  { name: "Ashok Nagar", labelKn: "ಅಶೋಕ್ ನಗರ", lat: 12.5174, lng: 76.8998 },
  { name: "Subhash Nagar", labelKn: "ಸುಭಾಷ್ ನಗರ", lat: 12.5295, lng: 76.9012 },
  { name: "V.V. Road", labelKn: "ವಿ.ವಿ. ರಸ್ತೆ", lat: 12.5228, lng: 76.8919 },
  { name: "Srirangapatna", labelKn: "ಶ್ರೀರಂಗಪಟ್ಟಣ", lat: 12.4184, lng: 76.6947 },
  { name: "Maddur", labelKn: "ಮದ್ದೂರು", lat: 12.5844, lng: 77.0439 },
  { name: "Pandavapura", labelKn: "ಪಾಂಡವಪುರ", lat: 12.4955, lng: 76.6675 },
  { name: "Tubina Kere", labelKn: "ತುಬಿನಕೆರೆ", lat: 12.5482, lng: 76.9421 },
  { name: "Guthalu", labelKn: "ಗುತ್ತಲು", lat: 12.5021, lng: 76.9125 },
  { name: "Induvalu", labelKn: "ಇಂಡುವಾಳು", lat: 12.5645, lng: 76.9718 },
];

export const SEARCH_RADIUS_OPTIONS = [5, 10, 25] as const;

export const FIND_BLOOD_RADIUS_OPTIONS = [1, 2, 5, 10, 15, 25, 50, 100] as const;

export const EXPANDING_RADIUS_STEPS = [2, 5, 10, 15, 25, 50, 100, 250, 600] as const;

export function getNextExpandingRadius(currentKm: number): number | null {
  for (const step of EXPANDING_RADIUS_STEPS) {
    if (step > currentKm) return step;
  }
  return null;
}

export interface KarnatakaDistrict {
  name: string;
  hq: string;
  labelKn: string;
  lat: number;
  lng: number;
  aliases?: readonly string[];
}

/** All 31 official districts of Karnataka for district-wise & expanding search */
export const KARNATAKA_DISTRICTS: KarnatakaDistrict[] = [
  { name: "Bagalkote", hq: "Bagalkote", labelKn: "ಬಾಗಲಕೋಟೆ", lat: 16.1691, lng: 75.6615, aliases: ["Bagalkot"] },
  { name: "Ballari", hq: "Ballari", labelKn: "ಬಳ್ಳಾರಿ", lat: 15.1394, lng: 76.9214, aliases: ["Bellary"] },
  { name: "Belagavi", hq: "Belagavi", labelKn: "ಬೆಳಗಾವಿ", lat: 15.8497, lng: 74.4977, aliases: ["Belgaum"] },
  { name: "Bengaluru Rural", hq: "Devanahalli", labelKn: "ಬೆಂಗಳೂರು ಗ್ರಾಮಾಂತರ", lat: 13.2466, lng: 77.7118, aliases: ["Bangalore Rural", "Doddaballapura"] },
  { name: "Bengaluru Urban", hq: "Bengaluru", labelKn: "ಬೆಂಗಳೂರು ನಗರ", lat: 12.9716, lng: 77.5946, aliases: ["Bengaluru", "Bangalore"] },
  { name: "Bidar", hq: "Bidar", labelKn: "ಬೀದರ್", lat: 17.9104, lng: 77.5199 },
  { name: "Chamarajanagara", hq: "Chamarajanagara", labelKn: "ಚಾಮರಾಜನಗರ", lat: 11.9261, lng: 76.9437, aliases: ["Chamarajanagar"] },
  { name: "Chikkaballapura", hq: "Chikkaballapura", labelKn: "ಚಿಕ್ಕಬಳ್ಳಾಪುರ", lat: 13.4355, lng: 77.7315, aliases: ["Chikkaballapur"] },
  { name: "Chikkamagaluru", hq: "Chikkamagaluru", labelKn: "ಚಿಕ್ಕಮಗಳೂರು", lat: 13.3161, lng: 75.772, aliases: ["Chikmagalur"] },
  { name: "Chitradurga", hq: "Chitradurga", labelKn: "ಚಿತ್ರದುರ್ಗ", lat: 14.2251, lng: 76.398 },
  { name: "Dakshina Kannada", hq: "Mangaluru", labelKn: "ದಕ್ಷಿಣ ಕನ್ನಡ", lat: 12.9141, lng: 74.856, aliases: ["Mangaluru", "Mangalore"] },
  { name: "Davanagere", hq: "Davanagere", labelKn: "ದಾವಣಗೆರೆ", lat: 14.4644, lng: 75.9218, aliases: ["Davangere"] },
  { name: "Dharwad", hq: "Dharwad", labelKn: "ಧಾರವಾಡ", lat: 15.4589, lng: 75.0078, aliases: ["Hubballi", "Hubli", "Hubballi-Dharwad"] },
  { name: "Gadag", hq: "Gadag", labelKn: "ಗದಗ", lat: 15.4315, lng: 75.6355 },
  { name: "Hassan", hq: "Hassan", labelKn: "ಹಾಸನ", lat: 13.0033, lng: 76.1004 },
  { name: "Haveri", hq: "Haveri", labelKn: "ಹಾವೇರಿ", lat: 14.7951, lng: 75.3991 },
  { name: "Kalaburagi", hq: "Kalaburagi", labelKn: "ಕಲಬುರಗಿ", lat: 17.3297, lng: 76.8343, aliases: ["Gulbarga"] },
  { name: "Kodagu", hq: "Madikeri", labelKn: "ಕೊಡಗು", lat: 12.4244, lng: 75.7382, aliases: ["Madikeri", "Coorg"] },
  { name: "Kolar", hq: "Kolar", labelKn: "ಕೋಲಾರ", lat: 13.1367, lng: 78.1292 },
  { name: "Koppal", hq: "Koppal", labelKn: "ಕೊಪ್ಪಳ", lat: 15.3547, lng: 76.1548 },
  { name: "Mandya", hq: "Mandya", labelKn: "ಮಂಡ್ಯ", lat: 12.5218, lng: 76.8951 },
  { name: "Mysuru", hq: "Mysuru", labelKn: "ಮೈಸೂರು", lat: 12.2958, lng: 76.6394, aliases: ["Mysore"] },
  { name: "Raichur", hq: "Raichur", labelKn: "ರಾಯಚೂರು", lat: 16.212, lng: 77.3439 },
  { name: "Ramanagara", hq: "Ramanagara", labelKn: "ರಾಮನಗರ", lat: 12.715, lng: 77.2813, aliases: ["Ramanagar"] },
  { name: "Shivamogga", hq: "Shivamogga", labelKn: "ಶಿವಮೊಗ್ಗ", lat: 13.9299, lng: 75.5681, aliases: ["Shimoga"] },
  { name: "Tumakuru", hq: "Tumakuru", labelKn: "ತುಮಕೂರು", lat: 13.3379, lng: 77.1173, aliases: ["Tumkur"] },
  { name: "Udupi", hq: "Udupi", labelKn: "ಉಡುಪಿ", lat: 13.3409, lng: 74.7421 },
  { name: "Uttara Kannada", hq: "Karwar", labelKn: "ಉತ್ತರ ಕನ್ನಡ", lat: 14.8136, lng: 74.129, aliases: ["Karwar"] },
  { name: "Vijayanagara", hq: "Hosapete", labelKn: "ವಿಜಯನಗರ", lat: 15.2689, lng: 76.3909, aliases: ["Hosapete", "Hospet"] },
  { name: "Vijayapura", hq: "Vijayapura", labelKn: "ವಿಜಯಪುರ", lat: 16.8302, lng: 75.71, aliases: ["Bijapur"] },
  { name: "Yadgir", hq: "Yadgir", labelKn: "ಯಾದಗಿರಿ", lat: 16.7701, lng: 77.1376, aliases: ["Yadgiri"] },
];

export function findDistrictByName(query: string): KarnatakaDistrict | null {
  const norm = query.trim().toLowerCase();
  if (!norm) return null;
  return (
    KARNATAKA_DISTRICTS.find(
      (d) =>
        d.name.toLowerCase() === norm ||
        d.hq.toLowerCase() === norm ||
        d.labelKn === query.trim() ||
        (d.aliases?.some((a) => a.toLowerCase() === norm) ?? false)
    ) ?? null
  );
}

/**
 * Resolve an institution/place's city + optional locality to an official
 * Karnataka district name when matched; otherwise returns the trimmed city
 * verbatim (never silently falls back to Mandya).
 */
export function resolveDistrictForPlace(city: string, locality?: string): string {
  const cityMatch = findDistrictByName(city);
  if (cityMatch) return cityMatch.name;
  if (locality) {
    if (MANDYA_LOCALITIES.some((l) => l.name.toLowerCase() === locality.trim().toLowerCase())) {
      return "Mandya";
    }
    const locMatch = findDistrictByName(locality);
    if (locMatch) return locMatch.name;
  }
  return city.trim() || "Unspecified";
}

/** Major Karnataka cities & district headquarters for statewide search */
export const KARNATAKA_CITIES: Array<{
  name: string;
  labelKn: string;
  lat: number;
  lng: number;
}> = [
  { name: "Bengaluru", labelKn: "ಬೆಂಗಳೂರು", lat: 12.9716, lng: 77.5946 },
  { name: "Mysuru", labelKn: "ಮೈಸೂರು", lat: 12.2958, lng: 76.6394 },
  { name: "Mangaluru", labelKn: "ಮಂಗಳೂರು", lat: 12.9141, lng: 74.856 },
  { name: "Hubballi", labelKn: "ಹುಬ್ಬಳ್ಳಿ", lat: 15.3647, lng: 75.124 },
  { name: "Dharwad", labelKn: "ಧಾರವಾಡ", lat: 15.4589, lng: 75.0078 },
  { name: "Belagavi", labelKn: "ಬೆಳಗಾವಿ", lat: 15.8497, lng: 74.4977 },
  { name: "Kalaburagi", labelKn: "ಕಲಬುರಗಿ", lat: 17.3297, lng: 76.8343 },
  { name: "Shivamogga", labelKn: "ಶಿವಮೊಗ್ಗ", lat: 13.9299, lng: 75.5681 },
  { name: "Tumakuru", labelKn: "ತುಮಕೂರು", lat: 13.3379, lng: 77.1173 },
  { name: "Davanagere", labelKn: "ದಾವಣಗೆರೆ", lat: 14.4644, lng: 75.9218 },
  { name: "Ballari", labelKn: "ಬಳ್ಳಾರಿ", lat: 15.1394, lng: 76.9214 },
  { name: "Udupi", labelKn: "ಉಡುಪಿ", lat: 13.3409, lng: 74.7421 },
  { name: "Hassan", labelKn: "ಹಾಸನ", lat: 13.0033, lng: 76.1004 },
  { name: "Vijayapura", labelKn: "ವಿಜಯಪುರ", lat: 16.8302, lng: 75.71 },
  { name: "Raichur", labelKn: "ರಾಯಚೂರು", lat: 16.212, lng: 77.3439 },
  { name: "Bidar", labelKn: "ಬೀದರ್", lat: 17.9104, lng: 77.5199 },
  { name: "Kolar", labelKn: "ಕೋಲಾರ", lat: 13.1367, lng: 78.1292 },
  { name: "Chikkamagaluru", labelKn: "ಚಿಕ್ಕಮಗಳೂರು", lat: 13.3161, lng: 75.772 },
  { name: "Madikeri", labelKn: "ಮಡಿಕೇರಿ", lat: 12.4244, lng: 75.7382 },
  { name: "Karwar", labelKn: "ಕಾರವಾರ", lat: 14.8136, lng: 74.129 },
  { name: "Chitradurga", labelKn: "ಚಿತ್ರದುರ್ಗ", lat: 14.2251, lng: 76.398 },
  { name: "Ramanagara", labelKn: "ರಾಮನಗರ", lat: 12.715, lng: 77.2813 },
  { name: "Chamarajanagara", labelKn: "ಚಾಮರಾಜನಗರ", lat: 11.9261, lng: 76.9437 },
  { name: "Chikkaballapura", labelKn: "ಚಿಕ್ಕಬಳ್ಳಾಪುರ", lat: 13.4355, lng: 77.7315 },
  { name: "Bagalkote", labelKn: "ಬಾಗಲಕೋಟೆ", lat: 16.1691, lng: 75.6615 },
  { name: "Gadag", labelKn: "ಗದಗ", lat: 15.4315, lng: 75.6355 },
  { name: "Haveri", labelKn: "ಹಾವೇರಿ", lat: 14.7951, lng: 75.3991 },
  { name: "Koppal", labelKn: "ಕೊಪ್ಪಳ", lat: 15.3547, lng: 76.1548 },
  { name: "Yadgir", labelKn: "ಯಾದಗಿರಿ", lat: 16.7701, lng: 77.1376 },
];

export const KARNATAKA_VIEWPORT: GeoPoint = {
  lat: 13.5,
  lng: 76.4,
};

export const KARNATAKA_BOUNDS = {
  minLat: 11.4,
  maxLat: 18.6,
  minLng: 74.0,
  maxLng: 78.7,
} as const;

export function isWithinKarnataka(point: GeoPoint): boolean {
  return (
    point.lat >= KARNATAKA_BOUNDS.minLat &&
    point.lat <= KARNATAKA_BOUNDS.maxLat &&
    point.lng >= KARNATAKA_BOUNDS.minLng &&
    point.lng <= KARNATAKA_BOUNDS.maxLng
  );
}

export function findExactPlaceByName(query: string): {
  name: string;
  labelKn: string;
  lat: number;
  lng: number;
} | null {
  const norm = query.trim().toLowerCase();
  if (!norm) return null;
  const districtMatch = findDistrictByName(query);
  if (districtMatch) {
    return {
      name: districtMatch.name,
      labelKn: districtMatch.labelKn,
      lat: districtMatch.lat,
      lng: districtMatch.lng,
    };
  }
  const all = [...MANDYA_LOCALITIES, ...KARNATAKA_CITIES];
  return (
    all.find(
      (l) => l.name.toLowerCase() === norm || l.labelKn === query.trim()
    ) ?? null
  );
}

export function defaultCityForPlace(placeName: string): string {
  return MANDYA_LOCALITIES.some((l) => l.name === placeName)
    ? "Mandya"
    : placeName;
}

export function findPlaceByName(query: string): {
  name: string;
  labelKn: string;
  lat: number;
  lng: number;
} | null {
  const norm = query.trim().toLowerCase();
  if (!norm) return null;
  const districtMatch = findDistrictByName(query);
  if (districtMatch) {
    return {
      name: districtMatch.name,
      labelKn: districtMatch.labelKn,
      lat: districtMatch.lat,
      lng: districtMatch.lng,
    };
  }
  const all = [...MANDYA_LOCALITIES, ...KARNATAKA_CITIES];
  const exact = all.find(
    (l) => l.name.toLowerCase() === norm || l.labelKn === query.trim()
  );
  if (exact) return exact;
  if (norm.length < 3) return null;
  return (
    all.find(
      (l) => l.name.toLowerCase().includes(norm) || l.labelKn.includes(query.trim())
    ) ??
    KARNATAKA_DISTRICTS.find(
      (d) =>
        d.name.toLowerCase().includes(norm) ||
        d.hq.toLowerCase().includes(norm) ||
        (d.aliases?.some((a) => a.toLowerCase().includes(norm)) ?? false)
    ) ??
    null
  );
}

/** Haversine great-circle distance in kilometers */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))) * 10) / 10;
}

export const DONATION_BADGES = [
  { count: 1, title: "First Contribution", labelKn: "ಮೊದಲ ಕೊಡುಗೆ" },
  { count: 3, title: "Three Verified Donations", labelKn: "ಮೂರು ದೃಢೀಕೃತ ದಾನಗಳು" },
  { count: 5, title: "Five Verified Donations", labelKn: "ಐದು ದೃಢೀಕೃತ ದಾನಗಳು" },
  { count: 10, title: "Ten Verified Donations", labelKn: "ಹತ್ತು ದೃಢೀಕೃತ ದಾನಗಳು" },
] as const;
