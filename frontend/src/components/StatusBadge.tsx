import { CheckCircle2, Clock, HelpCircle, Search, ShieldAlert, Sparkles, XCircle } from "lucide-react";
import type { AiStatus, ItemStatus, RecoveryStatus, ReportType, VerificationStatus } from "../types/models";

export function ReportTypeBadge({ type }: { type: ReportType }) {
  const isLost = type === "lost";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${
        isLost
          ? "border-rose-400/40 bg-rose-500/15 text-rose-200"
          : "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
      }`}
    >
      <Search className="h-3 w-3" aria-hidden="true" />
      {isLost ? "Lost" : "Found"}
    </span>
  );
}

export function ItemStatusBadge({ status }: { status: ItemStatus }) {
  const styles: Record<ItemStatus, string> = {
    open: "border-sky-400/40 bg-sky-500/15 text-sky-200",
    under_review: "border-amber-400/40 bg-amber-500/15 text-amber-200",
    matched: "border-indigo-400/40 bg-indigo-500/15 text-indigo-200",
    recovered: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
    closed: "border-slate-500/40 bg-slate-600/20 text-slate-300"
  };
  const labels: Record<ItemStatus, string> = {
    open: "Open",
    under_review: "Under Review",
    matched: "Matched",
    recovered: "Recovered",
    closed: "Closed"
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

export function AiStatusBadge({ status }: { status: AiStatus }) {
  const config: Record<AiStatus, { label: string; cls: string }> = {
    pending: { label: "AI Analyzing", cls: "border-amber-400/40 bg-amber-500/15 text-amber-200" },
    completed: { label: "Gemini Indexed", cls: "border-blue-400/40 bg-blue-500/20 text-blue-200" },
    fallback: { label: "Heuristic Match", cls: "border-slate-400/40 bg-slate-500/20 text-slate-200" },
    failed: { label: "AI Unavailable", cls: "border-rose-400/40 bg-rose-500/15 text-rose-200" }
  };
  const { label, cls } = config[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      <Sparkles className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  );
}

export function VerificationStatusBadge({ status }: { status: VerificationStatus }) {
  const map: Record<VerificationStatus, { label: string; cls: string; Icon: typeof Clock }> = {
    pending_verification: {
      label: "Verification Needed",
      cls: "border-amber-400/40 bg-amber-500/15 text-amber-200",
      Icon: HelpCircle
    },
    submitted_for_review: {
      label: "Awaiting Admin Review",
      cls: "border-sky-400/40 bg-sky-500/15 text-sky-200",
      Icon: Clock
    },
    approved: {
      label: "Admin Approved",
      cls: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
      Icon: CheckCircle2
    },
    rejected: {
      label: "Not Verified",
      cls: "border-rose-400/40 bg-rose-500/15 text-rose-200",
      Icon: XCircle
    }
  };
  const { label, cls, Icon } = map[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

export function RecoveryStatusBadge({ status }: { status: RecoveryStatus }) {
  const map: Record<RecoveryStatus, { label: string; cls: string }> = {
    approved_for_pickup: {
      label: "Ready for Pickup",
      cls: "border-sky-400/40 bg-sky-500/15 text-sky-200"
    },
    recovered: {
      label: "Recovered",
      cls: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
    },
    cancelled: {
      label: "Cancelled",
      cls: "border-rose-400/40 bg-rose-500/15 text-rose-200"
    }
  };
  const { label, cls } = map[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  );
}
