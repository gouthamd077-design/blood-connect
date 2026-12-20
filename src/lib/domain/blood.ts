import type { BloodGroup, GeoPoint } from "../types";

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
