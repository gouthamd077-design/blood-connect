"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  FlaskConical,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { haversineKm } from "@/lib/domain/blood";
import type { GeoPoint } from "@/lib/types";

interface DemoDonor {
  id: string;
  displayName: string;
  bloodGroup: string;
  locality: string;
  city: string;
  lat: number;
  lng: number;
  availability: string;
  lastConfirmed: string;
  donationPreference: string;
  verifiedDonations: number;
  phoneMasked: string;
  preferredTravelKm: number;
  lastDonationDate: string;
}

const DEMO_DONORS: DemoDonor[] = [
  {
    id: "DEMO-DNR-01",
    displayName: "Rahul K",
    bloodGroup: "A+",
    locality: "Subhash Nagar, Mandya",
    city: "Mandya",
    lat: 12.5262,
    lng: 76.9012,
    availability: "Available Now (Demo)",
    lastConfirmed: "Today (demo)",
    donationPreference: "Whole Blood / PRBC",
    verifiedDonations: 4,
    phoneMasked: "+91 XXXXX 00101 (Demo)",
    preferredTravelKm: 10,
    lastDonationDate: "4 months ago",
  },
  {
    id: "DEMO-DNR-02",
    displayName: "Sneha M",
    bloodGroup: "B+",
    locality: "PES College Road, Mandya",
    city: "Mandya",
    lat: 12.5174,
    lng: 76.8819,
    availability: "Available Now (Demo)",
    lastConfirmed: "Yesterday (demo)",
    donationPreference: "Whole Blood / Platelets",
    verifiedDonations: 3,
    phoneMasked: "+91 XXXXX 00102 (Demo)",
    preferredTravelKm: 15,
    lastDonationDate: "5 months ago",
  },
  {
    id: "DEMO-DNR-03",
    displayName: "Karthik R",
    bloodGroup: "O+",
    locality: "Holalu Road, Mandya",
    city: "Mandya",
    lat: 12.5591,
    lng: 76.9314,
    availability: "Available Now (Demo)",
    lastConfirmed: "2 days ago (demo)",
    donationPreference: "Whole Blood / PRBC",
    verifiedDonations: 6,
    phoneMasked: "+91 XXXXX 00103 (Demo)",
    preferredTravelKm: 20,
    lastDonationDate: "6 months ago",
  },
  {
    id: "DEMO-DNR-04",
    displayName: "Divya N",
    bloodGroup: "O-",
    locality: "Induvalu, Mandya",
    city: "Mandya",
    lat: 12.5482,
    lng: 76.8421,
    availability: "Available Now (Demo)",
    lastConfirmed: "Today (demo)",
    donationPreference: "Emergency PRBC",
    verifiedDonations: 5,
    phoneMasked: "+91 XXXXX 00104 (Demo)",
    preferredTravelKm: 25,
    lastDonationDate: "First-time eligible again",
  },
  {
    id: "DEMO-DNR-05",
    displayName: "Ananya S",
    bloodGroup: "AB+",
    locality: "Maddur Town",
    city: "Maddur",
    lat: 12.5844,
    lng: 77.0439,
    availability: "Available Now (Demo)",
    lastConfirmed: "1 day ago (demo)",
    donationPreference: "FFP / Whole Blood",
    verifiedDonations: 2,
    phoneMasked: "+91 XXXXX 00105 (Demo)",
    preferredTravelKm: 25,
    lastDonationDate: "7 months ago",
  },
  {
    id: "DEMO-DNR-06",
    displayName: "Darshan G",
    bloodGroup: "A-",
    locality: "Srirangapatna Fort Area",
    city: "Srirangapatna",
    lat: 12.4237,
    lng: 76.6829,
    availability: "Available Now (Demo)",
    lastConfirmed: "Today (demo)",
    donationPreference: "Whole Blood / SDP",
    verifiedDonations: 4,
    phoneMasked: "+91 XXXXX 00106 (Demo)",
    preferredTravelKm: 30,
    lastDonationDate: "5 months ago",
  },
  {
    id: "DEMO-DNR-07",
    displayName: "Priya V",
    bloodGroup: "B-",
    locality: "Pandavapura Town",
    city: "Pandavapura",
    lat: 12.4956,
    lng: 76.6675,
    availability: "Available Now (Demo)",
    lastConfirmed: "3 days ago (demo)",
    donationPreference: "Whole Blood",
    verifiedDonations: 1,
    phoneMasked: "+91 XXXXX 00107 (Demo)",
    preferredTravelKm: 25,
    lastDonationDate: "First-time donor",
  },
  {
    id: "DEMO-DNR-08",
    displayName: "Manoj P",
    bloodGroup: "AB-",
    locality: "Malavalli Main Road",
    city: "Malavalli",
    lat: 12.3852,
    lng: 77.0589,
    availability: "Available Now (Demo)",
    lastConfirmed: "2 days ago (demo)",
    donationPreference: "PRBC / Cryoprecipitate",
    verifiedDonations: 3,
    phoneMasked: "+91 XXXXX 00108 (Demo)",
    preferredTravelKm: 35,
    lastDonationDate: "8 months ago",
  },
  {
    id: "DEMO-DNR-09",
    displayName: "Meghana H",
    bloodGroup: "B+",
    locality: "Vijayanagar, Mysuru",
    city: "Mysuru",
    lat: 12.3267,
    lng: 76.6152,
    availability: "Available Now (Demo)",
    lastConfirmed: "Today (demo)",
    donationPreference: "Whole Blood / RDP",
    verifiedDonations: 7,
    phoneMasked: "+91 XXXXX 00109 (Demo)",
    preferredTravelKm: 30,
    lastDonationDate: "4 months ago",
  },
  {
    id: "DEMO-DNR-10",
    displayName: "Naveen T",
    bloodGroup: "O+",
    locality: "Channapatna Bus Stand",
    city: "Channapatna",
    lat: 12.6518,
    lng: 77.2067,
    availability: "Available Now (Demo)",
    lastConfirmed: "1 day ago (demo)",
    donationPreference: "Whole Blood / PRBC",
    verifiedDonations: 5,
    phoneMasked: "+91 XXXXX 00110 (Demo)",
    preferredTravelKm: 40,
    lastDonationDate: "5 months ago",
  },
];

export function DemoDonorsRadiusSection({
  origin,
  originLabel,
  radiusKm,
  bloodGroupFilter,
}: {
  origin: GeoPoint;
  originLabel: string;
  radiusKm: number;
  bloodGroupFilter: string;
}) {
  const [selected, setSelected] = useState<(DemoDonor & { distanceKm: number }) | null>(null);
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});
  const [simNotice, setSimNotice] = useState<string | null>(null);

  const matching = useMemo(() => {
    const cleanGroup = bloodGroupFilter.trim();
    return DEMO_DONORS.map((d) => ({
      ...d,
      distanceKm: haversineKm(origin, { lat: d.lat, lng: d.lng }),
    }))
      .filter((d) => d.distanceKm <= radiusKm)
      .filter((d) => (!cleanGroup ? true : d.bloodGroup === cleanGroup))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [origin, radiusKm, bloodGroupFilter]);

  function triggerSim(msg: string) {
    setSimNotice(msg);
    window.setTimeout(() => {
      setSimNotice((curr) => (curr === msg ? null : curr));
    }, 3500);
  }

  return (
    <section
      id="demo-donors-by-radius"
      className="space-y-3 border-t border-dashed border-[#CBD5E1] pt-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#FCD34D] bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.05em] text-[#92400E]">
              <FlaskConical className="h-3 w-3" aria-hidden="true" />
              Demo Data
            </span>
            <h3 className="text-[18px] font-extrabold text-[#0F172A]">
              Demo Donors Within {radiusKm} km ({matching.length})
            </h3>
          </div>
          <p className="mt-0.5 text-[13px] text-[#64748B]">
            Fictional preview donors calculated from <strong>{originLabel}</strong>{" "}
            using the map radius above{bloodGroupFilter ? ` for ${bloodGroupFilter}` : ""}.
            Click any person to view details. Separate from real accounts—no real calls or alerts.
          </p>
        </div>
      </div>

      {simNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-[13px] font-semibold text-[#166534]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
          <span>{simNotice}</span>
        </div>
      )}

      {matching.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 text-center text-[13px] text-[#64748B]">
          No demo donors fall within <strong>{radiusKm} km</strong> of {originLabel}
          {bloodGroupFilter ? ` matching ${bloodGroupFilter}` : ""}. Increase the map
          radius above or clear the blood group filter to preview demo donors.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {matching.map((d) => {
            const requested = Boolean(sentIds[d.id]);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelected(d)}
                className="flex items-start justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-[#DC2626] hover:shadow-md cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#DC2626] text-[13px] font-black text-white shadow-xs">
                    {d.bloodGroup}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-extrabold text-[#0F172A]">
                      {d.displayName}
                    </p>
                    <p className="truncate text-[12px] text-[#64748B]">
                      {d.locality} · <strong>{d.distanceKm.toFixed(1)} km</strong>
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-[#15803D]">
                      {requested ? "Demo Request Sent ✓" : d.availability}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-[#FCD34D] bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                  View
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Donor Detail Popup */}
      {selected && (
        <div
          className="fixed inset-0 z-[1200] flex items-center justify-center bg-[#0F172A]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-donor-detail-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#DC2626] text-[20px] font-extrabold text-white">
                  {selected.bloodGroup}
                </span>
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#FCD34D] bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                    Demo Data
                  </span>
                  <h4
                    id="demo-donor-detail-title"
                    className="mt-1 text-[20px] font-extrabold text-[#0F172A]"
                  >
                    {selected.displayName}
                  </h4>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
                aria-label="Close donor details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-[13px] text-[#334155]">
              <p className="flex items-center gap-2">
                <User className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
                <span>ID: <strong>{selected.id}</strong> (Fictional profile)</span>
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
                <span>
                  {selected.locality}, {selected.city} ·{" "}
                  <strong>{selected.distanceKm.toFixed(1)} km away</strong>
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                <span>Last confirmed: {selected.lastConfirmed}</span>
              </p>
              <p className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
                <span>
                  {selected.verifiedDonations} verified demo donations · Travel up to{" "}
                  {selected.preferredTravelKm} km
                </span>
              </p>
              <p>
                <strong>Preference:</strong> {selected.donationPreference}
              </p>
              <p>
                <strong>Last donation:</strong> {selected.lastDonationDate}
              </p>
              <p>
                <strong>Contact:</strong> {selected.phoneMasked}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  triggerSim(
                    `Simulated call preview for ${selected.displayName} (Demo only — no real call placed).`
                  )
                }
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <Phone className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
                Call (Demo)
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSim(
                    `Simulated message preview to ${selected.displayName} (Demo only — nothing sent).`
                  )
                }
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <MessageSquare className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                Message (Demo)
              </button>
            </div>

            <button
              type="button"
              disabled={Boolean(sentIds[selected.id])}
              onClick={() => {
                setSentIds((prev) => ({ ...prev, [selected.id]: true }));
                triggerSim(
                  `Demo donation request sent to ${selected.displayName} (no real notification sent).`
                );
                setSelected(null);
              }}
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-bold text-white transition-colors ${
                sentIds[selected.id]
                  ? "bg-[#16A34A] cursor-default"
                  : "bg-[#DC2626] hover:bg-[#B91C1C] cursor-pointer"
              }`}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {sentIds[selected.id]
                ? "Demo Request Sent"
                : "Send Donation Request (Demo)"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
