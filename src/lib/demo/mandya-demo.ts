import { haversineKm } from "@/lib/domain/blood";
import type { BloodComponent, BloodGroup, GeoPoint } from "@/lib/types";

export const DEMO_STORAGE_KEY = "bloodconnect_mandya_demo_v2";
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export type DemoRole = "requester" | "donor" | "hospital" | "blood_bank";
export type DemoRequestStatus =
  | "draft"
  | "pending_verification"
  | "approved"
  | "rejected"
  | "donor_accepted"
  | "donor_on_the_way"
  | "fulfilled";

export type DemoDonorStatus =
  | "available"
  | "unavailable"
  | "recently_donated";

export type DemoStockScenario = "available" | "limited" | "out_of_stock";

export interface SimpleBloodComponentCard {
  id: BloodComponent;
  title: string;
  shortDescription: string;
  learnMore: {
    whatItIs: string;
    whenDoctorsUseIt: string;
    storageAndHandling: string;
    importantNote: string;
  };
  liquidColor: string;
  liquidHighlight: string;
  softBg: string;
  fillPercent: number;
}

export const SIMPLE_BLOOD_COMPONENTS: SimpleBloodComponentCard[] = [
  {
    id: "whole_blood",
    title: "Whole Blood",
    shortDescription:
      "Blood containing red blood cells, plasma and platelets together.",
    learnMore: {
      whatItIs:
        "Whole blood is blood as it is naturally donated, before being separated into parts. It contains red blood cells, plasma, and platelets in one bag.",
      whenDoctorsUseIt:
        "Doctors may use it in major emergencies or heavy bleeding where multiple parts of blood are needed at once.",
      storageAndHandling:
        "Kept refrigerated between 2 °C and 6 °C inside licensed blood centres.",
      importantNote:
        "Only the treating hospital can confirm whether whole blood or a separated component is safest for the patient.",
    },
    liquidColor: "#DC2626",
    liquidHighlight: "#F87171",
    softBg: "#FEF2F2",
    fillPercent: 78,
  },
  {
    id: "prbc",
    title: "Packed Red Blood Cells",
    shortDescription:
      "The part of blood that carries oxygen to different parts of the body.",
    learnMore: {
      whatItIs:
        "Red blood cells are separated and concentrated into one bag so the patient receives oxygen-carrying cells without extra fluid.",
      whenDoctorsUseIt:
        "Commonly prescribed for severe anaemia, planned surgeries, childbirth blood loss, or accidents.",
      storageAndHandling:
        "Stored cold between 2 °C and 6 °C and crossmatched before transfusion.",
      importantNote:
        "The blood bank verifies compatibility between the donor unit and patient sample before every transfusion.",
    },
    liquidColor: "#991B1B",
    liquidHighlight: "#EF4444",
    softBg: "#FEE2E2",
    fillPercent: 72,
  },
  {
    id: "ffp",
    title: "Fresh Frozen Plasma",
    shortDescription:
      "The liquid part of blood that has been frozen to preserve proteins that help control bleeding.",
    learnMore: {
      whatItIs:
        "Plasma is the golden-yellow liquid portion of blood. Freezing it soon after donation protects important clotting proteins.",
      whenDoctorsUseIt:
        "Doctors may request it for serious liver conditions, severe burns, or bleeding caused by low clotting proteins.",
      storageAndHandling:
        "Stored frozen at or below −18 °C and thawed carefully right before use.",
      importantNote:
        "Plasma matching rules differ from red blood cell matching. The hospital blood centre always confirms compatibility.",
    },
    liquidColor: "#CA8A04",
    liquidHighlight: "#FACC15",
    softBg: "#FEFCE8",
    fillPercent: 68,
  },
  {
    id: "platelets",
    title: "Platelets",
    shortDescription:
      "Tiny parts of blood that help form clots and stop bleeding.",
    learnMore: {
      whatItIs:
        "Platelets are tiny blood cells that rush to the site of an injury and clump together to slow or stop bleeding.",
      whenDoctorsUseIt:
        "Often needed during dengue with very low platelet counts, cancer treatments, or major surgical bleeding.",
      storageAndHandling:
        "Kept at room temperature (20–24 °C) with gentle shaking, so shelf life is only a few days.",
      importantNote:
        "Because platelets expire quickly, timely hospital verification and fresh donor coordination matter.",
    },
    liquidColor: "#D97706",
    liquidHighlight: "#FBBF24",
    softBg: "#FFFBEB",
    fillPercent: 52,
  },
  {
    id: "cryoprecipitate",
    title: "Cryoprecipitate",
    shortDescription:
      "A concentrated part of plasma containing special proteins that help the blood clot.",
    learnMore: {
      whatItIs:
        "Cryoprecipitate is prepared from frozen plasma to concentrate specific clotting proteins into a smaller volume.",
      whenDoctorsUseIt:
        "Used in specific clotting emergencies, heavy obstetric bleeding, or low fibrinogen levels under specialist care.",
      storageAndHandling:
        "Stored frozen at or below −18 °C and pooled/thawed when ordered by the hospital.",
      importantNote:
        "This is a specialist blood product. Always follow the exact prescription written by the hospital doctor.",
    },
    liquidColor: "#EA580C",
    liquidHighlight: "#FB923C",
    softBg: "#FFF7ED",
    fillPercent: 42,
  },
  {
    id: "not_sure",
    title: "I Don't Know",
    shortDescription:
      "Not sure which blood component is needed? The hospital will confirm it for you.",
    learnMore: {
      whatItIs:
        "Choose this option if the hospital slip is unclear or you are raising the request before the doctor confirms the exact component.",
      whenDoctorsUseIt:
        "Patients and families should never guess or diagnose their own medical blood requirement.",
      storageAndHandling:
        "Donor matching waits safely until the hospital reviews the request and selects the confirmed component.",
      importantNote:
        "You can still search nearby blood banks immediately while waiting for hospital confirmation.",
    },
    liquidColor: "#64748B",
    liquidHighlight: "#94A3B8",
    softBg: "#F8FAFC",
    fillPercent: 60,
  },
];

export function getSimpleComponentTitle(id: BloodComponent): string {
  return (
    SIMPLE_BLOOD_COMPONENTS.find((c) => c.id === id)?.title ??
    (id === "other" ? "Other (Hospital to Confirm)" : id)
  );
}

export interface DemoDonor {
  id: string;
  name: string;
  locationLabel: string;
  bloodGroup: BloodGroup;
  location: GeoPoint;
  availability: DemoDonorStatus;
  confirmedAt: string; // ISO string relative to demo init
  verifiedDonations: number;
  phoneVerified: boolean;
  demoPhone: string;
  preferredRadiusKm: number;
  lastDonationDate: string;
  consentToContact: boolean;
  responseStatus: "none" | "invited" | "accepted" | "on_the_way" | "declined";
}

export interface DemoComponentInventory {
  whole_blood: number;
  prbc: number;
  ffp: number;
  platelets: number;
  cryoprecipitate: number;
}

export interface DemoBloodBank {
  id: string;
  name: string;
  address: string;
  operatingHours: string;
  demoPhone: string;
  category: "Government (Demo)" | "Charitable / Community (Demo)" | "Private (Demo)";
  location: GeoPoint;
  scenario: DemoStockScenario;
  availableGroups: BloodGroup[];
  inventoryByGroup: Record<BloodGroup, DemoComponentInventory>;
  lastUpdatedAt: string;
  lastConfirmationNote?: string;
}

export interface DemoHospital {
  id: string;
  name: string;
  locationLabel: string;
  address: string;
  demoPhone: string;
  emergencyPhone: string;
  location: GeoPoint;
  hasBloodBank: boolean;
  verificationStatus: "Demo Verified Hospital";
}

export interface DemoCamp {
  id: string;
  name: string;
  organiser: string;
  dateLabel: string;
  timeLabel: string;
  venue: string;
  slotsAvailable: number;
  demoPhone: string;
  location: GeoPoint;
  registered: boolean;
}

export interface DemoNotification {
  id: string;
  toRole: DemoRole;
  donorId?: string;
  title: string;
  body: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  hospitalName: string;
  distanceKm: number;
  urgency: "Critical" | "Urgent" | "Scheduled";
  hospitalVerified: boolean;
  createdAt: string;
  status: "unread" | "accepted" | "declined" | "on_the_way" | "read";
}

export interface DemoStockRequest {
  id: string;
  bloodBankId: string;
  bloodBankName: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  units: number;
  status: "pending" | "confirmed_available" | "limited_stock" | "out_of_stock";
  note: string;
  createdAt: string;
}

export interface DemoMessageEntry {
  id: string;
  targetName: string;
  targetType: "donor" | "blood_bank" | "hospital";
  kind: "call" | "message";
  text: string;
  createdAt: string;
}

export interface DemoBloodRequest {
  id: string;
  patientName: string;
  mobileNumber: string;
  state: string;
  district: string;
  city: string;
  hospitalId: string;
  bloodGroup: BloodGroup | null;
  bloodGroupUnknown: boolean;
  component: BloodComponent;
  units: number;
  urgency: "Critical" | "Urgent" | "Scheduled";
  neededDate: string;
  neededTime: string;
  hospitalRef: string;
  status: DemoRequestStatus;
  acceptedDonorId: string | null;
  createdAt: string;
}

export interface DemoDonationHistoryItem {
  id: string;
  donorId: string;
  date: string;
  centreName: string;
  component: string;
  status: "Demo Verified";
}

export interface MandyaDemoState {
  initializedAt: string;
  clockOffsetDays: number;
  activeRole: DemoRole;
  activeDonorId: string;
  radiusKm: number;
  activeStep: 1 | 2 | 3 | 4 | 5 | 6;
  request: DemoBloodRequest;
  hospitals: DemoHospital[];
  donors: DemoDonor[];
  bloodBanks: DemoBloodBank[];
  camps: DemoCamp[];
  notifications: DemoNotification[];
  stockRequests: DemoStockRequest[];
  messages: DemoMessageEntry[];
  donationHistory: DemoDonationHistoryItem[];
}

function daysAgoIso(baseMs: number, days: number): string {
  return new Date(baseMs - days * 24 * 60 * 60 * 1000).toISOString();
}

function buildGroupInventory(
  bPlus: DemoComponentInventory,
  otherMultiplier = 1
): Record<BloodGroup, DemoComponentInventory> {
  const mk = (w: number, p: number, f: number, pl: number, c: number): DemoComponentInventory => ({
    whole_blood: Math.max(0, Math.round(w * otherMultiplier)),
    prbc: Math.max(0, Math.round(p * otherMultiplier)),
    ffp: Math.max(0, Math.round(f * otherMultiplier)),
    platelets: Math.max(0, Math.round(pl * otherMultiplier)),
    cryoprecipitate: Math.max(0, Math.round(c * otherMultiplier)),
  });
  return {
    "B+": bPlus,
    "B-": mk(1, 2, 1, 1, 0),
    "O+": mk(4, 5, 3, 2, 1),
    "O-": mk(1, 1, 1, 0, 0),
    "A+": mk(3, 4, 2, 2, 1),
    "A-": mk(1, 1, 0, 0, 0),
    "AB+": mk(2, 2, 3, 1, 1),
    "AB-": mk(0, 1, 1, 0, 0),
  };
}

const MANDYA_HOSP_COORD: GeoPoint = { lat: 12.5218, lng: 76.8951 };

/** Compute a fictional sample coordinate at an exact straight-line distance & bearing from center. */
function offsetCoord(origin: GeoPoint, distanceKm: number, bearingDeg: number): GeoPoint {
  const rad = (bearingDeg * Math.PI) / 180;
  const dLat = (distanceKm / 111.32) * Math.cos(rad);
  const dLng =
    (distanceKm / (111.32 * Math.cos((origin.lat * Math.PI) / 180))) *
    Math.sin(rad);
  return {
    lat: Number((origin.lat + dLat).toFixed(5)),
    lng: Number((origin.lng + dLng).toFixed(5)),
  };
}

interface DonorSeedSpec {
  group: BloodGroup;
  names: [string, string, string, string];
  donations: [number, number, number, number];
  confirmedDaysAgo: [number, number, number, number];
  /** Slight angle shift per group so markers do not stack when viewing All groups */
  angleBase: number;
}

const ALL_GROUP_DONOR_SEEDS: DonorSeedSpec[] = [
  {
    group: "A+",
    names: ["Rahul Gowda", "Kiran Kumar", "Darshan M", "Naveen Kumar"],
    donations: [5, 3, 4, 2],
    confirmedDaysAgo: [0, 1, 2, 1],
    angleBase: 35,
  },
  {
    group: "A-",
    names: ["Harsha N", "Kavya R", "Pradeep S", "Divya Gowda"],
    donations: [4, 2, 6, 3],
    confirmedDaysAgo: [0, 1, 3, 2],
    angleBase: 75,
  },
  {
    group: "B+",
    names: ["Rahul K", "Sneha M", "Karthik R", "Ananya S"],
    donations: [4, 3, 6, 2],
    confirmedDaysAgo: [1, 2, 3, 1],
    angleBase: 42,
  },
  {
    group: "B-",
    names: ["Sandeep K", "Meghana B", "Rakesh M", "Pooja S"],
    donations: [3, 5, 2, 4],
    confirmedDaysAgo: [0, 1, 2, 1],
    angleBase: 115,
  },
  {
    group: "O+",
    names: ["Abhishek R", "Nandini K", "Varun Gowda", "Shwetha M"],
    donations: [7, 4, 3, 5],
    confirmedDaysAgo: [0, 1, 2, 1],
    angleBase: 155,
  },
  {
    group: "O-",
    names: ["Chethan S", "Priya R", "Manoj K", "Aishwarya N"],
    donations: [6, 3, 5, 2],
    confirmedDaysAgo: [0, 1, 3, 2],
    angleBase: 195,
  },
  {
    group: "AB+",
    names: ["Rohit M", "Bhavana S", "Tejas Gowda", "Keerthi R"],
    donations: [2, 4, 3, 6],
    confirmedDaysAgo: [0, 1, 2, 1],
    angleBase: 235,
  },
  {
    group: "AB-",
    names: ["Yashwanth K", "Lakshmi M", "Surya N", "Rekha S"],
    donations: [5, 2, 4, 3],
    confirmedDaysAgo: [0, 1, 3, 2],
    angleBase: 275,
  },
];

function buildMandyaDemoDonors(baseMs: number): DemoDonor[] {
  const donors: DemoDonor[] = [];
  const tiers: Array<{
    distKm: number;
    locLabel: string;
    prefRadius: number;
    bearingOffset: number;
  }> = [
    { distKm: 1.5, locLabel: "Mandya City", prefRadius: 10, bearingOffset: 0 },
    { distKm: 3.9, locLabel: "Mandya outskirts", prefRadius: 15, bearingOffset: 105 },
    { distKm: 6.1, locLabel: "Holalu area, Mandya", prefRadius: 20, bearingOffset: -18 },
    { distKm: 16.9, locLabel: "Maddur area", prefRadius: 25, bearingOffset: 24 },
  ];

  // Put Maddur-area Donor 4 cleanly in the Maddur direction (~60–72 deg NE) so hospital switch makes them closest!
  let serial = 1;
  for (const spec of ALL_GROUP_DONOR_SEEDS) {
    const slug = spec.group.toLowerCase().replace("+", "pos").replace("-", "neg");
    tiers.forEach((tier, idx) => {
      // Spread Maddur-area donors neatly around Maddur (bearing 64° ± ~6°)
      const bearing =
        idx === 3
          ? 64 + ((serial % 7) - 3) * 3.5
          : idx === 2
            ? 24 + ((serial % 5) - 2) * 14
            : spec.angleBase + tier.bearingOffset;
      const distJitter =
        idx === 0
          ? 1.5
          : idx === 1
            ? 3.85 + ((serial % 3) - 1) * 0.15
            : idx === 2
              ? 6.1 + ((serial % 3) - 1) * 0.25
              : 16.9 + ((serial % 3) - 1) * 0.4;
      const idSuffix =
        spec.group === "B+"
          ? ["rahul", "sneha", "karthik", "ananya"][idx]!
          : `${slug}_${idx + 1}`;
      donors.push({
        id: `demo_donor_${idSuffix}`,
        name: spec.names[idx]!,
        locationLabel: tier.locLabel,
        bloodGroup: spec.group,
        location: offsetCoord(MANDYA_HOSP_COORD, distJitter, bearing),
        availability: "available",
        confirmedAt: daysAgoIso(baseMs, spec.confirmedDaysAgo[idx]!),
        verifiedDonations: spec.donations[idx]!,
        phoneVerified: true,
        demoPhone: `+91 90000 00${String(serial).padStart(2, "0")} (Demo)`,
        preferredRadiusKm: tier.prefRadius,
        lastDonationDate: daysAgoIso(baseMs, 115 + idx * 18 + (serial % 12)).slice(0, 10),
        consentToContact: true,
        responseStatus: "none",
      });
      serial += 1;
    });
  }
  return donors;
}

/**
 * Generates a fresh Mandya Demo state with 32 fictional donors (4 for EVERY blood group)
 * and timestamps relative to `now`.
 * Straight-line Haversine distances from Mandya Demo Hospital (12.5218, 76.8951):
 *  - Donor 1 (Mandya City)       -> ~1.5 km  (inside 5 km)
 *  - Donor 2 (Mandya outskirts)  -> ~3.7–4.0 km (inside 5 km)
 *  - Donor 3 (Holalu area)       -> ~5.8–6.4 km (inside 10 km, outside 5 km)
 *  - Donor 4 (Maddur area)       -> ~16.5–17.3 km (inside 25 km, outside 10 km)
 */
export function createInitialDemoState(now: Date = new Date()): MandyaDemoState {
  const baseMs = now.getTime();
  const todayStr = now.toISOString().slice(0, 10);

  const hospitals: DemoHospital[] = [
    {
      id: "demo_hosp_mandya",
      name: "Mandya Demo Hospital",
      locationLabel: "Mandya City, Karnataka",
      address: "Hospital Road, Subhash Nagar, Mandya 571401 (Demo)",
      demoPhone: "+91 8232 000 001 (Demo)",
      emergencyPhone: "+91 8232 000 911 (Demo)",
      location: MANDYA_HOSP_COORD,
      hasBloodBank: true,
      verificationStatus: "Demo Verified Hospital",
    },
    {
      id: "demo_hosp_maddur",
      name: "Maddur Community Demo Hospital",
      locationLabel: "Maddur Town, Mandya District",
      address: "BM Road, Maddur 571428, Karnataka (Demo)",
      demoPhone: "+91 8232 000 002 (Demo)",
      emergencyPhone: "+91 8232 000 912 (Demo)",
      location: { lat: 12.5842, lng: 77.0439 },
      hasBloodBank: true,
      verificationStatus: "Demo Verified Hospital",
    },
  ];

  const donors: DemoDonor[] = buildMandyaDemoDonors(baseMs);

  const bloodBanks: DemoBloodBank[] = [
    {
      id: "demo_bank_central",
      name: "Mandya Central Demo Blood Bank",
      address: "Subhash Nagar Main Road, Mandya 571401 (Demo)",
      operatingHours: "Open 24 hours (Demo)",
      demoPhone: "+91 8232 000 201 (Demo)",
      category: "Government (Demo)",
      location: { lat: 12.527, lng: 76.8998 },
      scenario: "available",
      availableGroups: ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"],
      inventoryByGroup: buildGroupInventory(
        { whole_blood: 6, prbc: 8, ffp: 5, platelets: 4, cryoprecipitate: 3 },
        1
      ),
      lastUpdatedAt: new Date(baseMs - 40 * 60 * 1000).toISOString(),
    },
    {
      id: "demo_bank_community",
      name: "Mandya Community Demo Blood Centre",
      address: "Kuvempu Nagar Ring Road, Mandya 571401 (Demo)",
      operatingHours: "8:00 AM – 9:00 PM (Demo)",
      demoPhone: "+91 8232 000 202 (Demo)",
      category: "Charitable / Community (Demo)",
      location: { lat: 12.539, lng: 76.862 },
      scenario: "limited",
      availableGroups: ["A+", "B+", "O+", "AB+"],
      inventoryByGroup: buildGroupInventory(
        { whole_blood: 1, prbc: 1, ffp: 2, platelets: 1, cryoprecipitate: 0 },
        0.5
      ),
      lastUpdatedAt: new Date(baseMs - 2 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: "demo_bank_maddur",
      name: "Maddur Demo Blood Bank",
      address: "Pete Street, Maddur 571428, Mandya District (Demo)",
      operatingHours: "9:00 AM – 8:00 PM (Demo)",
      demoPhone: "+91 8232 000 203 (Demo)",
      category: "Private (Demo)",
      location: { lat: 12.5815, lng: 77.041 },
      scenario: "out_of_stock",
      availableGroups: ["O+", "A+"],
      inventoryByGroup: {
        ...buildGroupInventory(
          { whole_blood: 0, prbc: 0, ffp: 0, platelets: 0, cryoprecipitate: 0 },
          0
        ),
        "O+": { whole_blood: 2, prbc: 2, ffp: 1, platelets: 0, cryoprecipitate: 0 },
        "A+": { whole_blood: 1, prbc: 2, ffp: 0, platelets: 0, cryoprecipitate: 0 },
      },
      lastUpdatedAt: new Date(baseMs - 3 * 60 * 60 * 1000).toISOString(),
    },
  ];

  const camps: DemoCamp[] = [
    {
      id: "demo_camp_mandya",
      name: "Mandya Youth Blood Drive (Demo)",
      organiser: "Mandya College Health Club (Demo)",
      dateLabel: new Date(baseMs + 3 * 24 * 60 * 60 * 1000).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
      }),
      timeLabel: "9:30 AM – 3:30 PM",
      venue: "PES Campus Auditorium, Mandya (Demo)",
      slotsAvailable: 42,
      demoPhone: "+91 8232 000 301 (Demo)",
      location: { lat: 12.529, lng: 76.885 },
      registered: false,
    },
    {
      id: "demo_camp_maddur",
      name: "Maddur Community Health Camp (Demo)",
      organiser: "Cauvery Voluntary Donors Forum (Demo)",
      dateLabel: new Date(baseMs + 6 * 24 * 60 * 60 * 1000).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
      }),
      timeLabel: "10:00 AM – 4:00 PM",
      venue: "Town Hall Grounds, Maddur (Demo)",
      slotsAvailable: 35,
      demoPhone: "+91 8232 000 302 (Demo)",
      location: { lat: 12.583, lng: 77.048 },
      registered: false,
    },
  ];

  const donationHistory: DemoDonationHistoryItem[] = [
    {
      id: "hist_1",
      donorId: "demo_donor_rahul",
      date: daysAgoIso(baseMs, 120).slice(0, 10),
      centreName: "Mandya Central Demo Blood Bank",
      component: "Whole Blood",
      status: "Demo Verified",
    },
    {
      id: "hist_2",
      donorId: "demo_donor_rahul",
      date: daysAgoIso(baseMs, 240).slice(0, 10),
      centreName: "Mandya Demo Hospital",
      component: "Packed Red Blood Cells",
      status: "Demo Verified",
    },
    {
      id: "hist_3",
      donorId: "demo_donor_karthik",
      date: daysAgoIso(baseMs, 140).slice(0, 10),
      centreName: "Mandya Community Demo Blood Centre",
      component: "Platelets",
      status: "Demo Verified",
    },
  ];

  return {
    initializedAt: now.toISOString(),
    clockOffsetDays: 0,
    activeRole: "requester",
    activeDonorId: "demo_donor_apos_1",
    radiusKm: 25,
    activeStep: 6,
    request: {
      id: "DEMO-REQ-MANDYA-01",
      patientName: "Demo Patient",
      mobileNumber: "+91 90000 00000 (Demo)",
      state: "Karnataka",
      district: "Mandya",
      city: "Mandya",
      hospitalId: "demo_hosp_mandya",
      bloodGroup: "A+",
      bloodGroupUnknown: false,
      component: "prbc",
      units: 2,
      urgency: "Critical",
      neededDate: todayStr,
      neededTime: "18:00",
      hospitalRef: "MDH-DEMO-2026-041",
      status: "approved",
      acceptedDonorId: null,
      createdAt: now.toISOString(),
    },
    hospitals,
    donors,
    bloodBanks,
    camps,
    notifications: [],
    stockRequests: [],
    messages: [],
    donationHistory,
  };
}

/** Current simulated demo timestamp (respects [Simulate 7 Days Passing]). */
export function getDemoNowMs(state: Pick<MandyaDemoState, "clockOffsetDays">, realNowMs = Date.now()): number {
  return realNowMs + state.clockOffsetDays * 24 * 60 * 60 * 1000;
}

/** Donor is active only if available, not recently donated, and confirmed less than 7 days ago. */
export function isDemoDonorActive(donor: DemoDonor, demoNowMs: number): boolean {
  if (donor.availability !== "available") return false;
  const confirmedMs = new Date(donor.confirmedAt).getTime();
  if (!Number.isFinite(confirmedMs)) return false;
  return demoNowMs - confirmedMs < SEVEN_DAYS_MS;
}

export function getDemoDonorInactiveReason(
  donor: DemoDonor,
  demoNowMs: number
): string | null {
  if (donor.availability === "unavailable") return "Marked currently unavailable";
  if (donor.availability === "recently_donated") return "Recently donated (temporary deferral)";
  const confirmedMs = new Date(donor.confirmedAt).getTime();
  if (!Number.isFinite(confirmedMs) || demoNowMs - confirmedMs >= SEVEN_DAYS_MS) {
    return "Availability unconfirmed (7+ days)";
  }
  return null;
}

export interface DemoDonorWithDistance {
  donor: DemoDonor;
  distanceKm: number;
  active: boolean;
  inactiveReason: string | null;
}

export function getDonorsWithDistances(
  donors: DemoDonor[],
  hospital: DemoHospital,
  radiusKm: number,
  demoNowMs: number,
  options?: {
    bloodGroup?: BloodGroup | null;
    includeAcceptedOutsideRadius?: boolean;
  }
): DemoDonorWithDistance[] {
  return donors
    .filter((donor) =>
      options?.bloodGroup ? donor.bloodGroup === options.bloodGroup : true
    )
    .map((donor) => {
      const distanceKm = Number(haversineKm(hospital.location, donor.location).toFixed(1));
      const active = isDemoDonorActive(donor, demoNowMs);
      const inactiveReason = getDemoDonorInactiveReason(donor, demoNowMs);
      return { donor, distanceKm, active, inactiveReason };
    })
    .filter((entry) => {
      const isAccepted =
        entry.donor.responseStatus === "accepted" ||
        entry.donor.responseStatus === "on_the_way";
      if (isAccepted && options?.includeAcceptedOutsideRadius) return true;
      return entry.active && entry.distanceKm <= radiusKm;
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export interface DemoBloodBankWithDistance {
  bank: DemoBloodBank;
  distanceKm: number;
}

export function getBloodBanksWithinRadius(
  bloodBanks: DemoBloodBank[],
  hospital: DemoHospital,
  radiusKm: number
): DemoBloodBankWithDistance[] {
  return bloodBanks
    .map((bank) => ({
      bank,
      distanceKm: Number(haversineKm(hospital.location, bank.location).toFixed(1)),
    }))
    .filter((entry) => entry.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export function getDemoRelativeDayLabel(iso: string, demoNowMs: number): string {
  const diffDays = Math.floor((demoNowMs - new Date(iso).getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return `${diffDays} days ago`;
}

export function getComponentStockForBank(
  bank: DemoBloodBank,
  group: BloodGroup,
  component: BloodComponent
): number {
  const inv = bank.inventoryByGroup[group];
  if (!inv) return 0;
  if (component === "whole_blood" || component === "prbc" || component === "ffp" || component === "platelets" || component === "cryoprecipitate") {
    return inv[component];
  }
  return inv.whole_blood + inv.prbc;
}
