"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Clock, RefreshCw, ShieldAlert } from "lucide-react";
import {
  BLOOD_COMPONENTS,
  BLOOD_GROUPS,
  formatBloodGroup,
  getBloodComponentLabel,
} from "@/lib/domain/blood";
import { formatDateOnly, formatRelativeTime } from "@/lib/format";
import type {
  BloodRequest,
  BloodStockEntry,
  DonationRecord,
  InstitutionProfile,
} from "@/lib/types";
import { StatusBadge, requestStatusToBadge } from "./StatusBadge";

export function InstitutionDashboardClient({
  institution,
  initialStock,
  initialRequests,
  initialDonations,
}: {
  institution: InstitutionProfile;
  initialStock: BloodStockEntry[];
  initialRequests: BloodRequest[];
  initialDonations: DonationRecord[];
}) {
  const COMPONENT_KEYS = [
    ["whole_blood", "Whole"],
    ["prbc", "PRBC"],
    ["ffp", "FFP"],
    ["rdp", "RDP"],
    ["sdp", "SDP"],
    ["cryoprecipitate", "Cryo"],
  ] as const;

  const [stock, setStock] = useState(initialStock);
  const [expandedStockGroup, setExpandedStockGroup] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        avail: string;
        res: string;
        iss: string;
        components: Record<string, string>;
      }
    >
  >(() => {
    const map: Record<
      string,
      { avail: string; res: string; iss: string; components: Record<string, string> }
    > = {};
    for (const s of initialStock) {
      const components: Record<string, string> = {};
      for (const [key] of [
        ["whole_blood"],
        ["prbc"],
        ["ffp"],
        ["rdp"],
        ["sdp"],
        ["cryoprecipitate"],
      ]) {
        const val = s.componentStocks?.[key as keyof NonNullable<typeof s.componentStocks>];
        components[key] = val === null || val === undefined ? "" : String(val);
      }
      map[s.bloodGroup] = {
        avail: s.availableUnits === null ? "" : String(s.availableUnits),
        res: String(s.reservedUnits),
        iss: String(s.issuedUnits),
        components,
      };
    }
    return map;
  });
  const [requests, setRequests] = useState(initialRequests);
  const [verifyTarget, setVerifyTarget] = useState<BloodRequest | null>(null);
  const [verifyGroup, setVerifyGroup] = useState("");
  const [verifyComponent, setVerifyComponent] = useState("whole_blood");
  const [verifyUnits, setVerifyUnits] = useState(1);
  const [verifyUrgency, setVerifyUrgency] = useState("urgent");
  const [verifyStage2, setVerifyStage2] = useState("5");
  const [verifyStage3, setVerifyStage3] = useState("10");
  const [verifyNotes, setVerifyNotes] = useState("");
  const [donations, setDonations] = useState(initialDonations);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const isVerified = institution.verificationStatus === "verified";

  async function refreshRequests() {
    const res = await fetch("/api/requests", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { requests: BloodRequest[] };
      setRequests(data.requests);
    }
  }

  function openVerify(req: BloodRequest) {
    setVerifyTarget(req);
    setVerifyGroup(req.bloodGroupUnknown ? "" : req.bloodGroup);
    setVerifyComponent(req.bloodComponent ?? "whole_blood");
    setVerifyUnits(req.unitsRequested);
    setVerifyUrgency(req.urgency);
    setVerifyStage2(String(req.customStage2Minutes ?? 5));
    setVerifyStage3(String(req.customStage3Minutes ?? 10));
    setVerifyNotes("");
    setErr(null);
    setMsg(null);
  }

  async function actOnRequest(
    reqId: string,
    action:
      | "hospital_approve"
      | "hospital_reject"
      | "hospital_request_info"
      | "hospital_flag_duplicate"
      | "mark_fulfilled",
    extra?: Record<string, unknown>
  ) {
    setBusyKey(reqId);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch(`/api/requests/${reqId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErr(data.error ?? "Action could not be completed.");
        return;
      }
      setMsg(`Request ${reqId} updated (${action.replace(/_/g, " ")}).`);
      setVerifyTarget(null);
      await refreshRequests();
    } catch {
      setErr("Network error while updating request.");
    } finally {
      setBusyKey(null);
    }
  }

  async function refreshStock() {
    const res = await fetch("/api/stock", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { stock: BloodStockEntry[] };
      setStock(data.stock);
      const next: Record<
        string,
        { avail: string; res: string; iss: string; components: Record<string, string> }
      > = {};
      for (const s of data.stock) {
        const components: Record<string, string> = {};
        for (const [key] of COMPONENT_KEYS) {
          const val = s.componentStocks?.[key];
          components[key] = val === null || val === undefined ? "" : String(val);
        }
        next[s.bloodGroup] = {
          avail: s.availableUnits === null ? "" : String(s.availableUnits),
          res: String(s.reservedUnits),
          iss: String(s.issuedUnits),
          components,
        };
      }
      setDrafts(next);
    }
  }

  async function saveRow(row: BloodStockEntry) {
    const d = drafts[row.bloodGroup];
    if (!d) return;
    setBusyKey(row.bloodGroup);
    setMsg(null);
    setErr(null);

    const availableUnits = d.avail.trim() === "" ? null : Number(d.avail);
    const reservedUnits = Number(d.res || 0);
    const issuedUnits = Number(d.iss || 0);
    const componentStocks: Record<string, number | null> = {};
    for (const [key] of COMPONENT_KEYS) {
      const rawVal = (d.components?.[key] ?? "").trim();
      componentStocks[key] = rawVal === "" ? null : Number(rawVal);
    }

    try {
      const res = await fetch("/api/stock", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bloodGroup: row.bloodGroup,
          availableUnits,
          reservedUnits,
          issuedUnits,
          componentStocks,
          expectedVersion: row.version,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        conflict?: boolean;
        entry?: BloodStockEntry;
      };
      if (res.status === 409 && data.conflict) {
        setErr(data.error ?? "Conflicting stock edit detected. Refreshed latest counts.");
        await refreshStock();
        return;
      }
      if (!res.ok || !data.entry) {
        setErr(data.error ?? "Could not update stock row.");
        return;
      }
      setMsg(
        `Saved ${formatBloodGroup(row.bloodGroup)} (v${data.entry.version}).`
      );
      await refreshStock();
    } catch {
      setErr("Network error while saving stock.");
    } finally {
      setBusyKey(null);
    }
  }

  async function reviewDonation(
    id: string,
    decision: "verified" | "rejected" | "needs_info"
  ) {
    setBusyKey(id);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch(`/api/donations/${id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErr(data.error ?? "Could not review donation.");
        return;
      }
      setMsg(`Donation marked ${decision}.`);
      const listRes = await fetch("/api/donations", { cache: "no-store" });
      if (listRes.ok) {
        const listData = (await listRes.json()) as { donations: DonationRecord[] };
        setDonations(listData.donations);
      }
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-8">
      <section className="bc-card-elevated bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[13px] font-semibold text-[#526074]">
              {institution.type === "blood_bank" ? "Blood bank" : "Hospital"} •{" "}
              Reg. {institution.registrationNumber}
            </p>
            <h1 className="mt-0.5 text-[26px] font-extrabold text-[#19283E] md:text-[30px]">
              {institution.legalName}
            </h1>
            <p className="mt-1 text-[14px] text-[#526074]">
              {institution.address} • Rep: {institution.representativeName}
            </p>
          </div>

          <StatusBadge
            variant={
              institution.verificationStatus === "verified"
                ? "verified"
                : institution.verificationStatus === "pending_verification"
                  ? "pending"
                  : "emergency"
            }
            label={institution.verificationStatus.replace(/_/g, " ")}
          />
        </div>
      </section>

      {/* Pending Verification Gate (strictly blocks stock edits & clinical actions) */}
      {!isVerified ? (
        <section className="bc-card border-[#E8D2A3] bg-[#FDF2DC] p-6 space-y-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-6 w-6 text-[#D99A36] shrink-0" />
            <div>
              <h2 className="text-[20px] font-bold text-[#734809]">
                Verification pending — publishing blocked
              </h2>
              <p className="mt-1 text-[15px] text-[#734809]">
                An administrator must review and verify your submitted details
                before you can publish blood stock or perform clinical actions.
                This restriction is enforced on the server for all API calls.
              </p>
            </div>
          </div>

          <dl className="mt-4 grid gap-3 rounded-xl bg-white/80 p-4 text-[14px] sm:grid-cols-2">
            <div>
              <dt className="text-[#526074]">Legal name</dt>
              <dd className="font-semibold text-[#19283E]">
                {institution.legalName}
              </dd>
            </div>
            <div>
              <dt className="text-[#526074]">Registration number</dt>
              <dd className="font-semibold text-[#19283E]">
                {institution.registrationNumber}
              </dd>
            </div>
            <div>
              <dt className="text-[#526074]">Contact</dt>
              <dd className="font-semibold text-[#19283E]">
                {institution.contactPhone} • {institution.contactEmail}
              </dd>
            </div>
            <div>
              <dt className="text-[#526074]">Evidence submitted</dt>
              <dd className="font-semibold text-[#19283E]">
                {institution.evidenceFileName ?? "None attached"}
              </dd>
            </div>
          </dl>
        </section>
      ) : (
        <>
          {/* Blood Stock Editor */}
          <section className="bc-card bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[20px] font-bold text-[#19283E]">
                  Blood stock inventory (8 groups)
                </h2>
                <p className="text-[13px] text-[#526074]">
                  Atomic updates with version checking prevent conflicting edits.
                  Leave Available blank to mark a group unreported.
                </p>
              </div>
              <button
                type="button"
                onClick={refreshStock}
                className="bc-btn-neutral !min-h-[40px] !text-[13px]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>

            {msg && (
              <p role="status" className="rounded-xl bg-[#E6F5ED] px-3.5 py-2 text-[14px] font-medium text-[#115E36]">
                {msg}
              </p>
            )}
            {err && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-[#FCF6F5] px-3.5 py-2.5 text-[14px] font-medium text-[#751D29]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#BE2142]" />
                <span>{err}</span>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[#E5E0D8] text-[12px] uppercase text-[#526074]">
                    <th className="py-2.5 pr-3">Group</th>
                    <th className="py-2.5 pr-3">Available</th>
                    <th className="py-2.5 pr-3">Reserved</th>
                    <th className="py-2.5 pr-3">Issued</th>
                    <th className="py-2.5 pr-3">Last updated</th>
                    <th className="py-2.5 pr-3">Ver.</th>
                    <th className="py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE8]">
                  {stock.map((row) => {
                    const d = drafts[row.bloodGroup] ?? {
                      avail: "",
                      res: "0",
                      iss: "0",
                      components: {},
                    };
                    const isExpanded = expandedStockGroup === row.bloodGroup;
                    return (
                      <React.Fragment key={row.bloodGroup}>
                      <tr>
                        <td className="py-3 pr-3 font-extrabold text-[16px] text-[#BE2142]">
                          {formatBloodGroup(row.bloodGroup)}
                        </td>
                        <td className="py-3 pr-3">
                          <input
                            type="number"
                            min={0}
                            aria-label={`${row.bloodGroup} available units`}
                            value={d.avail}
                            placeholder="Unrep."
                            onChange={(e) =>
                              setDrafts((p) => ({
                                ...p,
                                [row.bloodGroup]: { ...d, avail: e.target.value },
                              }))
                            }
                            className="bc-input !min-h-[42px] w-24 !px-2.5"
                          />
                        </td>
                        <td className="py-3 pr-3">
                          <input
                            type="number"
                            min={0}
                            aria-label={`${row.bloodGroup} reserved units`}
                            value={d.res}
                            onChange={(e) =>
                              setDrafts((p) => ({
                                ...p,
                                [row.bloodGroup]: { ...d, res: e.target.value },
                              }))
                            }
                            className="bc-input !min-h-[42px] w-24 !px-2.5"
                          />
                        </td>
                        <td className="py-3 pr-3">
                          <input
                            type="number"
                            min={0}
                            aria-label={`${row.bloodGroup} issued units`}
                            value={d.iss}
                            onChange={(e) =>
                              setDrafts((p) => ({
                                ...p,
                                [row.bloodGroup]: { ...d, iss: e.target.value },
                              }))
                            }
                            className="bc-input !min-h-[42px] w-24 !px-2.5"
                          />
                        </td>
                        <td className="py-3 pr-3 text-[13px] text-[#526074]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {formatRelativeTime(row.lastUpdatedAt)}
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-[12px] text-[#526074]">
                          v{row.version}
                        </td>
                        <td className="py-3 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedStockGroup(isExpanded ? null : row.bloodGroup)
                            }
                            className="bc-btn-neutral !min-h-[40px] !px-3 !text-[12px]"
                          >
                            {isExpanded ? "Hide parts" : "Components"}
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === row.bloodGroup}
                            onClick={() => saveRow(row)}
                            className="bc-btn-primary !min-h-[40px] !px-4 !text-[13px]"
                          >
                            {busyKey === row.bloodGroup ? "Saving…" : "Save"}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-[#F8FAFC]">
                          <td colSpan={7} className="px-3 py-3">
                            <p className="mb-2 text-[12px] font-semibold text-[#475569]">
                              Component-wise stock for {formatBloodGroup(row.bloodGroup)} (leave blank if unreported — never auto-filled):
                            </p>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                              {COMPONENT_KEYS.map(([key, label]) => (
                                <label key={key} className="block text-[11px] font-bold text-[#334155]">
                                  {label}
                                  <input
                                    type="number"
                                    min={0}
                                    placeholder="—"
                                    value={d.components?.[key] ?? ""}
                                    onChange={(e) =>
                                      setDrafts((p) => ({
                                        ...p,
                                        [row.bloodGroup]: {
                                          ...d,
                                          components: {
                                            ...d.components,
                                            [key]: e.target.value,
                                          },
                                        },
                                      }))
                                    }
                                    className="bc-input mt-1 !min-h-[38px] !px-2 text-[13px]"
                                  />
                                </label>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Pending Hospital Verification Queue */}
          <section className="bc-card border-[#FDE68A] bg-[#FFFBEB] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[20px] font-bold text-[#172033]">
                  Pending hospital verification (
                  {
                    requests.filter(
                      (r) =>
                        r.status === "pending_hospital_verification" ||
                        r.status === "needs_info"
                    ).length
                  }
                  )
                </h2>
                <p className="text-[13px] text-[#734809]">
                  Donor notifications stay paused until you confirm the blood
                  group, component, units, and urgency.
                </p>
              </div>
              <button
                type="button"
                onClick={refreshRequests}
                className="bc-btn-neutral !min-h-[38px] !px-3.5 !text-[13px]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>

            {requests.filter(
              (r) =>
                r.status === "pending_hospital_verification" ||
                r.status === "needs_info"
            ).length === 0 ? (
              <p className="text-[14px] text-[#734809]">
                No blood requests are waiting for hospital verification right now.
              </p>
            ) : (
              <div className="space-y-3">
                {requests
                  .filter(
                    (r) =>
                      r.status === "pending_hospital_verification" ||
                      r.status === "needs_info"
                  )
                  .map((req) => {
                    const badge = requestStatusToBadge(req.status);
                    return (
                      <div
                        key={req.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FDE68A] bg-white p-4"
                      >
                        <div className="space-y-0.5">
                          <p className="font-bold text-[#172033]">
                            {req.id} •{" "}
                            {req.bloodGroupUnknown
                              ? "Group TBD"
                              : formatBloodGroup(req.bloodGroup)}{" "}
                            · {getBloodComponentLabel(req.bloodComponent, req.bloodComponentOther)}{" "}
                            ({req.unitsRequested} unit{req.unitsRequested === 1 ? "" : "s"})
                          </p>
                          <p className="text-[13px] text-[#526074]">
                            Patient: {req.patientName || req.requesterName} •{" "}
                            {req.hospitalName} • Urgency:{" "}
                            <strong className="uppercase">{req.urgency}</strong>
                            {req.hospitalReferenceId ? ` • Ref: ${req.hospitalReferenceId}` : ""}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge variant={badge.variant} label={badge.label} />
                          <Link
                            href={`/requests/${req.id}`}
                            className="bc-btn-neutral !min-h-[38px] !px-3 !text-[13px]"
                          >
                            View
                          </Link>
                          <button
                            type="button"
                            onClick={() => openVerify(req)}
                            className="bc-btn-primary !min-h-[38px] !px-3.5 !text-[13px]"
                          >
                            Verify &amp; review
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}

            {verifyTarget && (
              <div className="rounded-2xl border border-[#C8102E]/30 bg-white p-5 space-y-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[17px] font-bold text-[#172033]">
                    Verify &amp; confirm {verifyTarget.id}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setVerifyTarget(null)}
                    className="text-[13px] font-semibold text-[#526074] hover:text-[#172033] cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                {verifyTarget.supportingDocStoragePath && (
                  <a
                    href={`/api/${verifyTarget.supportingDocStoragePath}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#C8102E] hover:underline"
                  >
                    Download private supporting document ({verifyTarget.supportingDocFileName})
                  </a>
                )}

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold">Confirmed Blood Group</label>
                    <select
                      value={verifyGroup}
                      onChange={(e) => setVerifyGroup(e.target.value)}
                      className="bc-input !min-h-[42px]"
                    >
                      <option value="">Select group</option>
                      {BLOOD_GROUPS.map((bg) => (
                        <option key={bg} value={bg}>
                          {formatBloodGroup(bg)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold">Confirmed Component</label>
                    <select
                      value={verifyComponent}
                      onChange={(e) => setVerifyComponent(e.target.value)}
                      className="bc-input !min-h-[42px]"
                    >
                      {BLOOD_COMPONENTS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.shortLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold">Confirmed Units</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={verifyUnits}
                      onChange={(e) => setVerifyUnits(Number(e.target.value))}
                      className="bc-input !min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold">Confirmed Urgency</label>
                    <select
                      value={verifyUrgency}
                      onChange={(e) => setVerifyUrgency(e.target.value)}
                      className="bc-input !min-h-[42px]"
                    >
                      <option value="critical">Critical</option>
                      <option value="urgent">Urgent</option>
                      <option value="scheduled">Scheduled</option>
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold">Expand to 10 km (min)</label>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={verifyStage2}
                      onChange={(e) => setVerifyStage2(e.target.value)}
                      className="bc-input !min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold">Expand to 25 km (min)</label>
                    <input
                      type="number"
                      min={2}
                      max={360}
                      value={verifyStage3}
                      onChange={(e) => setVerifyStage3(e.target.value)}
                      className="bc-input !min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-semibold">Verification notes / reason</label>
                    <input
                      type="text"
                      value={verifyNotes}
                      onChange={(e) => setVerifyNotes(e.target.value)}
                      placeholder="Optional note or info request"
                      className="bc-input !min-h-[42px]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyKey === verifyTarget.id}
                    onClick={() =>
                      actOnRequest(verifyTarget.id, "hospital_approve", {
                        bloodGroup: verifyGroup || undefined,
                        bloodComponent: verifyComponent,
                        unitsRequested: verifyUnits,
                        urgency: verifyUrgency,
                        customStage2Minutes: Number(verifyStage2) || undefined,
                        customStage3Minutes: Number(verifyStage3) || undefined,
                        notes: verifyNotes || undefined,
                      })
                    }
                    className="bc-btn-primary !bg-[#16A34A] !border-[#16A34A] !min-h-[40px] !px-4 !text-[13px]"
                  >
                    Approve &amp; start 5 km search
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === verifyTarget.id}
                    onClick={() =>
                      actOnRequest(verifyTarget.id, "hospital_request_info", {
                        notes: verifyNotes || undefined,
                      })
                    }
                    className="bc-btn-neutral !min-h-[40px] !px-4 !text-[13px]"
                  >
                    Request info
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === verifyTarget.id}
                    onClick={() =>
                      actOnRequest(verifyTarget.id, "hospital_flag_duplicate", {
                        notes: verifyNotes || undefined,
                      })
                    }
                    className="bc-btn-neutral !min-h-[40px] !px-4 !text-[13px]"
                  >
                    Flag duplicate
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === verifyTarget.id}
                    onClick={() =>
                      actOnRequest(verifyTarget.id, "hospital_reject", {
                        notes: verifyNotes || undefined,
                      })
                    }
                    className="bc-btn-secondary !min-h-[40px] !px-4 !text-[13px]"
                  >
                    Reject
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Active Matching & In-Progress Requests */}
          <section className="bc-card bg-white p-6 space-y-4">
            <h2 className="text-[20px] font-bold text-[#19283E]">
              Active verified requests (
              {requests.filter((r) => r.status === "matching" || r.status === "in_progress").length}
              )
            </h2>
            {requests.filter((r) => r.status === "matching" || r.status === "in_progress").length === 0 ? (
              <p className="text-[14px] text-[#526074]">
                No matching or in-progress requests currently assigned.
              </p>
            ) : (
              <div className="space-y-3">
                {requests
                  .filter((r) => r.status === "matching" || r.status === "in_progress")
                  .map((req) => {
                  const badge = requestStatusToBadge(req.status);
                  return (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E0D8] p-4"
                    >
                      <div>
                        <p className="font-bold text-[#19283E]">
                          {req.id} • {formatBloodGroup(req.bloodGroup)} ·{" "}
                          {getBloodComponentLabel(req.bloodComponent, req.bloodComponentOther)} (
                          {req.unitsRequested} unit(s))
                        </p>
                        <p className="text-[13px] text-[#526074]">
                          {req.hospitalName} • Radius {req.currentRadiusKm} km • Needed{" "}
                          {formatDateOnly(req.neededByDate)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <StatusBadge variant={badge.variant} label={badge.label} />
                        <Link
                          href={`/requests/${req.id}`}
                          className="bc-btn-secondary !min-h-[40px] !px-3.5 !text-[13px]"
                        >
                          Open &amp; confirm
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Donation Verification Queue */}
          <section className="bc-card bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[20px] font-bold text-[#19283E]">
                Donation verification queue
              </h2>
              <StatusBadge
                variant={institution.clinicalPermissionsGranted ? "verified" : "pending"}
                label={
                  institution.clinicalPermissionsGranted
                    ? "Clinical permission granted"
                    : "Clinical permission required"
                }
              />
            </div>

            {donations.filter((d) => d.status === "pending").length === 0 ? (
              <p className="text-[14px] text-[#526074]">
                No pending donations awaiting verification.
              </p>
            ) : (
              <div className="space-y-3">
                {donations
                  .filter((d) => d.status === "pending")
                  .map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E0D8] p-4"
                    >
                      <div>
                        <p className="font-bold text-[#19283E]">
                          {d.donorName} — {d.facilityName}
                        </p>
                        <p className="text-[13px] text-[#526074]">
                          {formatDateOnly(d.donationDate)} •{" "}
                          {d.donationType.replace(/_/g, " ")}
                        </p>
                      </div>
                      {institution.clinicalPermissionsGranted ? (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyKey === d.id}
                            onClick={() => reviewDonation(d.id, "verified")}
                            className="bc-btn-primary !bg-[#18834B] !border-[#18834B] !min-h-[38px] !px-3.5 !text-[13px]"
                          >
                            Verify &amp; issue cert
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === d.id}
                            onClick={() => reviewDonation(d.id, "needs_info")}
                            className="bc-btn-neutral !min-h-[38px] !px-3.5 !text-[13px]"
                          >
                            Request info
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === d.id}
                            onClick={() => reviewDonation(d.id, "rejected")}
                            className="bc-btn-neutral !min-h-[38px] !px-3.5 !text-[13px]"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[13px] text-[#734809]">
                          Await admin clinical permission
                        </span>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
