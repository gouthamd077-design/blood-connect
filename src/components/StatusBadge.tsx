import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  HelpCircle,
  Info,
  Radio,
  ShieldAlert,
} from "lucide-react";

type BadgeVariant =
  | "emergency"
  | "urgent"
  | "pending"
  | "verified"
  | "matching"
  | "unavailable"
  | "unreported"
  | "outdated"
  | "neutral";

const STYLES: Record<
  BadgeVariant,
  { bg: string; text: string; iconColor: string; Icon: typeof Info }
> = {
  emergency: {
    bg: "bg-[#751D29]",
    text: "text-white",
    iconColor: "text-white",
    Icon: AlertCircle,
  },
  urgent: {
    bg: "bg-[#F6E4E6]",
    text: "text-[#751D29]",
    iconColor: "text-[#751D29]",
    Icon: ShieldAlert,
  },
  pending: {
    bg: "bg-[#FDF2DC]",
    text: "text-[#734809]",
    iconColor: "text-[#D99A36]",
    Icon: Clock,
  },
  verified: {
    bg: "bg-[#E6F5ED]",
    text: "text-[#115E36]",
    iconColor: "text-[#18834B]",
    Icon: CheckCircle2,
  },
  matching: {
    bg: "bg-[#EDF2F7]",
    text: "text-[#19283E]",
    iconColor: "text-[#19283E]",
    Icon: Radio,
  },
  unavailable: {
    bg: "bg-[#F1EFEA]",
    text: "text-[#526074]",
    iconColor: "text-[#526074]",
    Icon: Ban,
  },
  unreported: {
    bg: "bg-[#F1EFEA]",
    text: "text-[#526074]",
    iconColor: "text-[#526074]",
    Icon: HelpCircle,
  },
  outdated: {
    bg: "bg-[#FDF2DC]",
    text: "text-[#734809]",
    iconColor: "text-[#D99A36]",
    Icon: Clock,
  },
  neutral: {
    bg: "bg-[#F0EDE8]",
    text: "text-[#19283E]",
    iconColor: "text-[#526074]",
    Icon: Info,
  },
};

export function StatusBadge({
  variant,
  label,
  className = "",
}: {
  variant: BadgeVariant;
  label: string;
  className?: string;
}) {
  const cfg = STYLES[variant];
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold leading-tight ${cfg.bg} ${cfg.text} ${className}`}
    >
      <Icon className={`h-3.5 w-3.5 shrink-0 ${cfg.iconColor}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function requestStatusToBadge(status: string): {
  variant: BadgeVariant;
  label: string;
} {
  switch (status) {
    case "pending_hospital_verification":
      return { variant: "pending", label: "Pending Hospital Verification" };
    case "needs_info":
      return { variant: "urgent", label: "More Info Requested" };
    case "rejected":
      return { variant: "unavailable", label: "Rejected by Hospital" };
    case "pending_review":
      return { variant: "pending", label: "Duplicate Review" };
    case "matching":
      return { variant: "matching", label: "Searching Donors" };
    case "in_progress":
      return { variant: "pending", label: "Donor Accepted / In Progress" };
    case "fulfilled":
      return { variant: "verified", label: "Donation Completed" };
    case "cancelled":
      return { variant: "unavailable", label: "Cancelled" };
    case "expired":
      return { variant: "outdated", label: "Expired" };
    default:
      return { variant: "neutral", label: status };
  }
}

export function stockFreshnessToBadge(state: string): {
  variant: BadgeVariant;
  label: string;
} {
  switch (state) {
    case "available":
      return { variant: "verified", label: "Reported available" };
    case "unavailable":
      return { variant: "unavailable", label: "Unavailable (0)" };
    case "outdated":
      return { variant: "outdated", label: "Outdated report" };
    case "unreported":
      return { variant: "unreported", label: "Unreported" };
    case "unverified":
      return { variant: "pending", label: "Unverified centre" };
    default:
      return { variant: "neutral", label: state };
  }
}
