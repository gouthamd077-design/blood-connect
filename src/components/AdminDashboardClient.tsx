"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Play, RefreshCw } from "lucide-react";
import { formatBloodGroup } from "@/lib/domain/blood";
import { formatDateOnly, formatDateTime } from "@/lib/format";
import type {
  AdminLogRecord,
  BloodRequest,
  DonationRecord,
  InstitutionProfile,
  ReportRecord,
} from "@/lib/types";
import { StatusBadge, requestStatusToBadge } from "./StatusBadge";

interface AdminOverviewData {
  metrics: {
    totalUsers: number;
    verifiedInstitutions: number;
    pendingInstitutions: number;
    activeRequests: number;
    completedRequests: number;
    flaggedRequests: number;
    pendingDonations: number;
    openReports: number;
  };
  institutions: InstitutionProfile[];
  requests: BloodRequest[];
  donations: DonationRecord[];
  reports: ReportRecord[];
  logs: AdminLogRecord[];
}

export function AdminDashboardClient({
  initialData,
}: {
  initialData: AdminOverviewData;
}) {
  const [data, setData] = useState(initialData);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/admin/overview", { cache: "no-store" });
    if (res.ok) {
      const next = (await res.json()) as AdminOverviewData;
      setData(next);
    }
  }

  async function institutionAction(
    id: string,
    action:
      | "verify"
      | "reject"
      | "suspend"
      | "reinstate"
      | "grant_clinical"
      | "revoke_clinical"
  ) {
    setBusy(`${id}:${action}`);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/institutions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reason: `Admin action: ${action.replace(/_/g, " ")}`,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Action failed.");
      setMsg(`Updated institution (${action.replace(/_/g, " ")}).`);
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(null);
    }
  }

  async function requestAction(
    id: string,
    action: "approve_flagged" | "reject_flagged"
  ) {
    setBusy(`${id}:${action}`);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch(`/api/requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          notes:
            action === "approve_flagged"
              ? "Approved by administrator after duplicate check."
              : "Closed as duplicate by administrator.",
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Action failed.");
      setMsg(`Request ${id}: ${action.replace(/_/g, " ")}.`);
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(null);
    }
  }

  async function donationAction(
    id: string,
    decision: "verified" | "rejected" | "needs_info"
  ) {
    setBusy(`${id}:${decision}`);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch(`/api/donations/${id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Failed.");
      setMsg(`Donation ${decision}.`);
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(null);
    }
  }

  async function runEscalationNow() {
    setBusy("cron");
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch("/api/cron/escalate", { method: "POST" });
      const json = (await res.json()) as {
        summary?: {
          processed: number;
          escalated: number;
          expired: number;
          newlyInvited: number;
        };
        error?: string;
      };
      if (!res.ok || !json.summary) {
        throw new Error(json.error ?? "Escalation task failed.");
      }
      setMsg(
        `Escalation task finished: ${json.summary.processed} processed, ${json.summary.escalated} escalated, ${json.summary.expired} expired, ${json.summary.newlyInvited} new invitations.`
      );
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(null);
    }
  }

  const flagged = data.requests.filter((r) => r.status === "pending_review");
  const pendingDonations = data.donations.filter((d) => d.status === "pending");

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold text-[#19283E] md:text-[34px]">
            Administrator console
          </h1>
          <p className="text-[15px] text-[#526074]">
            Totals calculated directly from database records. All decisions are
            logged with actor and timestamp.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy === "cron"}
            onClick={runEscalationNow}
            className="bc-btn-secondary !min-h-[42px] !text-[14px]"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            {busy === "cron" ? "Running…" : "Run escalation & expiry"}
          </button>
          <button
            type="button"
            onClick={refresh}
            className="bc-btn-neutral !min-h-[42px] !text-[14px]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {msg && (
        <p role="status" className="rounded-xl bg-[#E6F5ED] px-4 py-2.5 text-[14px] font-medium text-[#115E36]">
          {msg}
        </p>
      )}
      {err && (
        <p role="alert" className="rounded-xl bg-[#FCF6F5] px-4 py-2.5 text-[14px] font-medium text-[#751D29]">
          {err}
        </p>
      )}

      {/* Real Computed Totals */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Total users", value: data.metrics.totalUsers },
          { label: "Verified centres", value: data.metrics.verifiedInstitutions },
          { label: "Active requests", value: data.metrics.activeRequests },
          { label: "Completed", value: data.metrics.completedRequests },
          { label: "Flagged reviews", value: data.metrics.flaggedRequests },
          { label: "Pending donations", value: data.metrics.pendingDonations },
        ].map((m) => (
          <div key={m.label} className="bc-card bg-white p-4">
            <p className="text-[12px] font-medium text-[#526074]">{m.label}</p>
            <p className="mt-1 text-[26px] font-extrabold text-[#19283E]">
              {m.value}
            </p>
          </div>
        ))}
      </div>

      {/* Flagged Duplicate Review Queue */}
      <section className="bc-card bg-white p-6 space-y-4">
        <h2 className="text-[20px] font-bold text-[#19283E]">
          Flagged request review queue ({flagged.length})
        </h2>
        {flagged.length === 0 ? (
          <p className="text-[14px] text-[#526074]">
            No suspected duplicates awaiting review.
          </p>
        ) : (
          <div className="space-y-3">
            {flagged.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[#E8D2A3] bg-[#FDFBF6] p-4"
              >
                <div className="max-w-xl">
                  <p className="font-bold text-[#19283E]">
                    {r.id} • {formatBloodGroup(r.bloodGroup)} (
                    {r.unitsRequested} unit(s)) — {r.hospitalName}
                  </p>
                  <p className="mt-1 text-[13px] text-[#734809]">
                    {r.flaggedReason}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => requestAction(r.id, "approve_flagged")}
                    className="bc-btn-primary !min-h-[38px] !px-3.5 !text-[13px]"
                  >
                    Approve &amp; match
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => requestAction(r.id, "reject_flagged")}
                    className="bc-btn-neutral !min-h-[38px] !px-3.5 !text-[13px]"
                  >
                    Close duplicate
                  </button>
                  <Link
                    href={`/requests/${r.id}`}
                    className="bc-btn-neutral !min-h-[38px] !px-3.5 !text-[13px]"
                  >
                    Inspect
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Institution Verification & Oversight */}
      <section className="bc-card bg-white p-6 space-y-4">
        <h2 className="text-[20px] font-bold text-[#19283E]">
          Institutions ({data.institutions.length})
        </h2>
        <div className="space-y-3">
          {data.institutions.map((inst) => (
            <div
              key={inst.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[#E5E0D8] p-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-[#19283E]">{inst.legalName}</p>
                  <StatusBadge
                    variant={
                      inst.verificationStatus === "verified"
                        ? "verified"
                        : inst.verificationStatus === "pending_verification"
                          ? "pending"
                          : "emergency"
                    }
                    label={inst.verificationStatus.replace(/_/g, " ")}
                  />
                  {inst.clinicalPermissionsGranted && (
                    <StatusBadge variant="verified" label="Clinical staff" />
                  )}
                </div>
                <p className="text-[13px] text-[#526074]">
                  {inst.type === "blood_bank" ? "Blood bank" : "Hospital"} • Reg:{" "}
                  {inst.registrationNumber} • {inst.address}
                </p>
                {inst.evidenceStoragePath && (
                  <a
                    href={`/api/${inst.evidenceStoragePath}`}
                    className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#BE2142] hover:underline"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download private evidence ({inst.evidenceFileName})
                  </a>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {inst.verificationStatus === "pending_verification" && (
                  <>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => institutionAction(inst.id, "verify")}
                      className="bc-btn-primary !bg-[#18834B] !border-[#18834B] !min-h-[38px] !px-3.5 !text-[13px]"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => institutionAction(inst.id, "reject")}
                      className="bc-btn-neutral !min-h-[38px] !px-3.5 !text-[13px]"
                    >
                      Reject
                    </button>
                  </>
                )}
                {inst.verificationStatus === "verified" && (
                  <>
                    {inst.clinicalPermissionsGranted ? (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() =>
                          institutionAction(inst.id, "revoke_clinical")
                        }
                        className="bc-btn-neutral !min-h-[38px] !px-3 !text-[13px]"
                      >
                        Revoke clinical
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() =>
                          institutionAction(inst.id, "grant_clinical")
                        }
                        className="bc-btn-secondary !min-h-[38px] !px-3 !text-[13px]"
                      >
                        Grant clinical
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => institutionAction(inst.id, "suspend")}
                      className="bc-btn-neutral !min-h-[38px] !px-3 !text-[13px]"
                    >
                      Suspend
                    </button>
                  </>
                )}
                {(inst.verificationStatus === "suspended" ||
                  inst.verificationStatus === "rejected") && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => institutionAction(inst.id, "reinstate")}
                    className="bc-btn-secondary !min-h-[38px] !px-3.5 !text-[13px]"
                  >
                    Reinstate
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pending Donations */}
      <section className="bc-card bg-white p-6 space-y-4">
        <h2 className="text-[20px] font-bold text-[#19283E]">
          Pending donation verifications ({pendingDonations.length})
        </h2>
        {pendingDonations.length === 0 ? (
          <p className="text-[14px] text-[#526074]">No pending donations.</p>
        ) : (
          <div className="space-y-2.5">
            {pendingDonations.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E0D8] p-4"
              >
                <div>
                  <p className="font-semibold text-[#19283E]">
                    {d.donorName} — {d.facilityName}
                  </p>
                  <p className="text-[13px] text-[#526074]">
                    {formatDateOnly(d.donationDate)} •{" "}
                    {d.donationType.replace(/_/g, " ")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => donationAction(d.id, "verified")}
                    className="bc-btn-primary !bg-[#18834B] !border-[#18834B] !min-h-[38px] !px-3.5 !text-[13px]"
                  >
                    Verify
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => donationAction(d.id, "rejected")}
                    className="bc-btn-neutral !min-h-[38px] !px-3.5 !text-[13px]"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* All Requests Snapshot */}
      <section className="bc-card bg-white p-6 space-y-3">
        <h2 className="text-[20px] font-bold text-[#19283E]">
          All requests ({data.requests.length})
        </h2>
        <div className="space-y-2">
          {data.requests.slice(0, 10).map((r) => {
            const badge = requestStatusToBadge(r.status);
            return (
              <Link
                key={r.id}
                href={`/requests/${r.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F0EDE8] px-4 py-3 hover:border-[#BE2142]"
              >
                <span className="text-[14px] font-semibold text-[#19283E]">
                  {r.id} • {formatBloodGroup(r.bloodGroup)} — {r.hospitalName} (
                  {r.currentRadiusKm} km)
                </span>
                <StatusBadge variant={badge.variant} label={badge.label} />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Audit Logs */}
      <section className="bc-card bg-white p-6 space-y-3">
        <h2 className="text-[20px] font-bold text-[#19283E]">
          Audit log ({data.logs.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#E5E0D8] text-[11px] uppercase text-[#526074]">
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 pr-3">Actor</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Target</th>
                <th className="py-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE8]">
              {data.logs.slice(0, 30).map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 pr-3 whitespace-nowrap text-[#526074]">
                    {formatDateTime(l.createdAt)}
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-[#19283E]">
                    {l.actorName} ({l.actorRole})
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[12px] text-[#BE2142]">
                    {l.action}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[12px] text-[#526074]">
                    {l.targetId}
                  </td>
                  <td className="py-2.5 text-[#526074]">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
