import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Flag,
  FolderKanban,
  PackageCheck,
  ShieldCheck,
  Users,
  XCircle
} from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ScoreMeter } from "../components/ScoreMeter";
import {
  ItemStatusBadge,
  RecoveryStatusBadge,
  ReportTypeBadge,
  VerificationStatusBadge
} from "../components/StatusBadge";
import { useAuth } from "../context/useAuth";
import {
  adminManageUserAccount,
  adminUpdateItemReport,
  fetchAdminMatchContext,
  reviewMatchAndRecovery,
  subscribeAdminActivityLogs,
  subscribeAdminItems,
  subscribeAdminMatches,
  subscribeAdminRecoveries,
  subscribeAdminUsers
} from "../services/detectiveService";
import type {
  ActivityLogEntry,
  ItemReport,
  ItemStatus,
  MatchCandidate,
  MatchSecretAdminView,
  ModerationFlag,
  RecoveryRecord,
  UserProfile,
  UserRole
} from "../types/models";

interface InspectedContext {
  lostItem: ItemReport | null;
  foundItem: ItemReport | null;
  lostSecret: string;
  foundSecret: string;
  matchSecret: MatchSecretAdminView | null;
  recovery: RecoveryRecord | null;
}

type AdminTab = "queue" | "uncertain" | "reports" | "users" | "recoveries" | "activity";

export function AdminDashboardPage() {
  const { user: currentUser, isConfigured } = useAuth();
  const [items, setItems] = useState<ItemReport[]>([]);
  const [matches, setMatches] = useState<MatchCandidate[]>([]);
  const [recoveries, setRecoveries] = useState<RecoveryRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>([]);

  const [tab, setTab] = useState<AdminTab>("queue");
  const [reportFilter, setReportFilter] = useState<string>("all");
  const [selectedMatch, setSelectedMatch] = useState<MatchCandidate | null>(null);
  const [context, setContext] = useState<InspectedContext | null>(null);
  const [loadingContext, setLoadingContext] = useState(false);

  const [pickupLocation, setPickupLocation] = useState("Main Security Office — Desk B");
  const [adminNotes, setAdminNotes] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isConfigured) return;
    const onErr = (e: Error) => setError(e.message);
    const unsubI = subscribeAdminItems(setItems, onErr);
    const unsubM = subscribeAdminMatches(setMatches, onErr);
    const unsubR = subscribeAdminRecoveries(setRecoveries, onErr);
    const unsubU = subscribeAdminUsers(setUsers, onErr);
    const unsubA = subscribeAdminActivityLogs(setActivityLogs, onErr);
    return () => {
      unsubI();
      unsubM();
      unsubR();
      unsubU();
      unsubA();
    };
  }, [isConfigured]);

  const totalLost = useMemo(() => items.filter((i) => i.reportType === "lost").length, [items]);
  const totalFound = useMemo(() => items.filter((i) => i.reportType === "found").length, [items]);
  const pendingVerifications = useMemo(
    () =>
      matches.filter(
        (m) =>
          m.verificationStatus === "submitted_for_review" ||
          m.verificationStatus === "pending_verification"
      ),
    [matches]
  );
  const queueMatches = useMemo(
    () => matches.filter((m) => m.verificationStatus === "submitted_for_review"),
    [matches]
  );
  const uncertainMatches = useMemo(
    () =>
      matches.filter(
        (m) =>
          m.needsAdminReview &&
          m.verificationStatus !== "approved" &&
          m.verificationStatus !== "rejected"
      ),
    [matches]
  );
  const recoveredCount = useMemo(
    () => recoveries.filter((r) => r.recoveryStatus === "recovered").length,
    [recoveries]
  );

  const filteredReports = useMemo(() => {
    if (reportFilter === "flagged") {
      return items.filter((i) => i.moderationFlag && i.moderationFlag !== "none");
    }
    if (reportFilter === "lost" || reportFilter === "found") {
      return items.filter((i) => i.reportType === reportFilter);
    }
    return items;
  }, [items, reportFilter]);

  const inspectMatch = async (match: MatchCandidate) => {
    setSelectedMatch(match);
    setLoadingContext(true);
    setError(null);
    setFeedback(null);
    try {
      const ctx = await fetchAdminMatchContext(match);
      setContext(ctx);
      if (ctx.recovery?.pickupLocation) setPickupLocation(ctx.recovery.pickupLocation);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load confidential match context.");
    } finally {
      setLoadingContext(false);
    }
  };

  const handleDecision = async (decision: "approve_recovery" | "mark_recovered" | "reject_match") => {
    if (!selectedMatch || actionBusy) return;
    setActionBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await reviewMatchAndRecovery({
        matchId: selectedMatch.matchId,
        decision,
        pickupLocation: pickupLocation.trim(),
        adminNotes: adminNotes.trim()
      });
      setFeedback(`Action completed: recovery status is now "${res.recoveryStatus}".`);
      const refreshed = await fetchAdminMatchContext(selectedMatch);
      setContext(refreshed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply administrator decision.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleReportUpdate = async (
    itemId: string,
    updates: { status?: ItemStatus; moderationFlag?: ModerationFlag }
  ) => {
    setActionBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await adminUpdateItemReport({ itemId, ...updates });
      setFeedback(`Updated report ${itemId}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update report.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleUserUpdate = async (
    targetUserId: string,
    updates: { role?: UserRole; disabled?: boolean }
  ) => {
    if (targetUserId === currentUser?.userId) return;
    setActionBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await adminManageUserAccount({ targetUserId, ...updates });
      setFeedback(`Updated user ${targetUserId}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update user account.");
    } finally {
      setActionBusy(false);
    }
  };

  const displayedMatches = tab === "uncertain" ? uncertainMatches : matches;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
          Administrator Dashboard
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Monitor campus reports, review confidential verification claims, manage users, and
          authorize item recoveries.
        </p>
      </div>

      <section aria-label="Platform metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="detective-card p-5">
          <p className="text-xs font-medium text-slate-300">Total Lost Reports</p>
          <p className="mt-2 font-display text-3xl font-bold text-rose-200">{totalLost}</p>
        </div>
        <div className="detective-card p-5">
          <p className="text-xs font-medium text-slate-300">Total Found Reports</p>
          <p className="mt-2 font-display text-3xl font-bold text-emerald-200">{totalFound}</p>
        </div>
        <div className="detective-card p-5">
          <p className="text-xs font-medium text-slate-300">Potential AI Matches</p>
          <p className="mt-2 font-display text-3xl font-bold text-detective-cyan">
            {matches.length}
          </p>
        </div>
        <div className="detective-card p-5">
          <p className="text-xs font-medium text-slate-300">Pending Verifications</p>
          <p className="mt-2 font-display text-3xl font-bold text-amber-200">
            {pendingVerifications.length}
          </p>
        </div>
        <div className="detective-card p-5">
          <p className="text-xs font-medium text-slate-300">Successfully Recovered</p>
          <p className="mt-2 font-display text-3xl font-bold text-emerald-300">{recoveredCount}</p>
        </div>
      </section>

      <div role="group" aria-label="Administrator sections" className="flex flex-wrap gap-2">
        {[
          { id: "queue", label: `Match Review (${queueMatches.length} submitted)` },
          { id: "uncertain", label: `Uncertain Matches (${uncertainMatches.length})` },
          { id: "reports", label: `All Reports (${items.length})` },
          { id: "users", label: `Users (${users.length})` },
          { id: "recoveries", label: `Recovery Approval (${recoveries.length})` },
          { id: "activity", label: `Activity Log (${activityLogs.length})` }
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id as AdminTab)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === item.id
                ? "bg-detective-blue text-white"
                : "border border-navy-700 bg-navy-900 text-slate-300 hover:text-white"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3.5 text-sm text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3.5 text-sm text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {tab === "reports" ? (
        <section aria-label="All reports management" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-white">All Reports Management</h2>
            <select
              aria-label="Filter reports"
              className="detective-input w-auto"
              value={reportFilter}
              onChange={(e) => setReportFilter(e.target.value)}
            >
              <option value="all">All Reports</option>
              <option value="lost">Lost Only</option>
              <option value="found">Found Only</option>
              <option value="flagged">Flagged (Suspicious / Duplicate)</option>
            </select>
          </div>

          {filteredReports.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No reports in this view"
              description="Submitted lost and found reports will appear here for moderation and status updates."
            />
          ) : (
            <div className="space-y-3">
              {filteredReports.map((item) => (
                <article
                  key={item.itemId}
                  className="detective-card flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <ReportTypeBadge type={item.reportType} />
                      <ItemStatusBadge status={item.status} />
                      {item.moderationFlag && item.moderationFlag !== "none" && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-xs text-amber-200">
                          <Flag className="h-3 w-3" aria-hidden="true" />
                          {item.moderationFlag}
                        </span>
                      )}
                      <span className="font-mono text-[11px] text-slate-400">{item.itemId}</span>
                    </div>
                    <h3 className="font-semibold text-white">{item.itemName}</h3>
                    <p className="text-xs text-slate-300">
                      {item.category} • {item.color} • {item.location}
                    </p>
                  </div>

                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                    <select
                      aria-label={`Update status for ${item.itemName}`}
                      className="detective-input w-full py-1.5 text-xs sm:w-auto"
                      value={item.status}
                      disabled={actionBusy}
                      onChange={(e) =>
                        handleReportUpdate(item.itemId, { status: e.target.value as ItemStatus })
                      }
                    >
                      <option value="open">OPEN</option>
                      <option value="under_review">UNDER REVIEW</option>
                      <option value="matched">MATCHED</option>
                      <option value="recovered">RECOVERED</option>
                      <option value="closed">CLOSED</option>
                    </select>

                    <select
                      aria-label={`Moderation flag for ${item.itemName}`}
                      className="detective-input w-full py-1.5 text-xs sm:w-auto"
                      value={item.moderationFlag ?? "none"}
                      disabled={actionBusy}
                      onChange={(e) =>
                        handleReportUpdate(item.itemId, {
                          moderationFlag: e.target.value as ModerationFlag
                        })
                      }
                    >
                      <option value="none">Clean (No Flag)</option>
                      <option value="suspicious">Flag Suspicious</option>
                      <option value="duplicate">Flag Duplicate</option>
                    </select>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : tab === "users" ? (
        <section aria-label="User management" className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-white">User Management</h2>
          {users.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No users found"
              description="Registered student and administrator accounts will appear here."
            />
          ) : (
            <div className="space-y-3">
              {users.map((u) => {
                const isSelf = u.userId === currentUser?.userId;
                return (
                  <article
                    key={u.userId}
                    className="detective-card flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-white">{u.name}</p>
                        <span className="rounded bg-detective-blue/20 px-2 py-0.5 text-[11px] font-semibold uppercase text-detective-cyan">
                          {u.role}
                        </span>
                        {u.disabled && (
                          <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-200">
                            Suspended
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{u.email}</p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isSelf || actionBusy}
                        aria-label={
                          u.role === "admin"
                            ? `Set ${u.name} to Student`
                            : `Grant Admin to ${u.name}`
                        }
                        onClick={() =>
                          handleUserUpdate(u.userId, {
                            role: u.role === "admin" ? "student" : "admin"
                          })
                        }
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        {u.role === "admin" ? "Set Student" : "Grant Admin"}
                      </button>
                      <button
                        type="button"
                        disabled={isSelf || actionBusy}
                        aria-label={u.disabled ? `Reactivate ${u.name}` : `Suspend ${u.name}`}
                        onClick={() => handleUserUpdate(u.userId, { disabled: !u.disabled })}
                        className="btn-danger px-3 py-1.5 text-xs"
                      >
                        {u.disabled ? "Reactivate" : "Suspend"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : tab === "recoveries" ? (
        recoveries.length === 0 ? (
          <EmptyState
            icon={PackageCheck}
            title="No recovery approvals yet"
            description="Approved ownership claims and completed handoffs appear here with administrator audit trails."
          />
        ) : (
          <div className="space-y-3">
            {recoveries.map((rec) => (
              <article
                key={rec.recoveryId}
                className="detective-card flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <RecoveryStatusBadge status={rec.recoveryStatus} />
                    <span className="text-xs text-slate-400">Match ID: {rec.matchId}</span>
                  </div>
                  <p className="mt-2 text-sm text-white">Pickup Desk: {rec.pickupLocation}</p>
                  {rec.adminNotes && <p className="mt-1 text-xs text-slate-300">{rec.adminNotes}</p>}
                </div>
                <p className="text-xs text-slate-400">Approved by {rec.approvedBy}</p>
              </article>
            ))}
          </div>
        )
      ) : tab === "activity" ? (
        activityLogs.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No activity logged yet"
            description="System matching runs, moderation changes, and recovery approvals are recorded here."
          />
        ) : (
          <div className="space-y-2.5">
            {activityLogs.map((log) => (
              <article key={log.logId} className="detective-card flex flex-col justify-between gap-2 p-4 sm:flex-row sm:items-center">
                <div>
                  <span className="rounded bg-navy-800 px-2 py-0.5 font-mono text-[11px] text-detective-cyan">
                    {log.action}
                  </span>
                  <p className="mt-1 text-sm text-slate-100">{log.summary}</p>
                </div>
                <p className="shrink-0 text-xs text-slate-400">
                  {new Date(log.createdAtMs).toLocaleString()}
                </p>
              </article>
            ))}
          </div>
        )
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-3 lg:col-span-5">
            {displayedMatches.length === 0 ? (
              <EmptyState
                icon={ClipboardCheck}
                title="Queue is clear"
                description="No matches currently require attention in this view."
              />
            ) : (
              displayedMatches.map((m) => (
                <button
                  key={m.matchId}
                  type="button"
                  onClick={() => inspectMatch(m)}
                  className={`detective-card w-full p-4 text-left transition-colors ${
                    selectedMatch?.matchId === m.matchId
                      ? "border-detective-blue ring-2 ring-detective-blue/40"
                      : "hover:border-navy-600"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <VerificationStatusBadge status={m.verificationStatus} />
                    <span className="text-xs font-bold text-detective-cyan">{m.matchScore}%</span>
                  </div>
                  <p className="mt-2 truncate text-xs text-slate-300">Match: {m.matchId}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                    {m.matchReasons[0] ?? "Potential match detected"}
                  </p>
                </button>
              ))
            )}
          </div>

          <div className="min-w-0 lg:col-span-7">
            {!selectedMatch ? (
              <EmptyState
                icon={ShieldCheck}
                title="Select a match to review"
                description="Choose a candidate match on the left to inspect confidential verification answers and coordinate recovery."
              />
            ) : loadingContext ? (
              <div className="detective-card p-6 text-sm text-slate-300" role="status">
                Loading confidential verification records...
              </div>
            ) : (
              <section className="detective-card space-y-5 p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-800 pb-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      Match Review: {selectedMatch.matchId}
                    </h2>
                    <VerificationStatusBadge status={selectedMatch.verificationStatus} />
                  </div>
                  <div className="w-44">
                    <ScoreMeter score={selectedMatch.matchScore} />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-navy-800 bg-navy-950/70 p-4">
                    <p className="text-xs font-semibold uppercase text-rose-300">Lost Report</p>
                    <p className="mt-1 font-semibold text-white">
                      {context?.lostItem?.itemName ?? selectedMatch.lostItemId}
                    </p>
                    <p className="mt-1 text-xs text-slate-300">{context?.lostItem?.description}</p>
                    <p className="mt-2 text-xs text-amber-200">
                      Private Details: {context?.lostSecret || "None provided"}
                    </p>
                  </div>

                  <div className="rounded-xl border border-navy-800 bg-navy-950/70 p-4">
                    <p className="text-xs font-semibold uppercase text-emerald-300">Found Report</p>
                    <p className="mt-1 font-semibold text-white">
                      {context?.foundItem?.itemName ?? selectedMatch.foundItemId}
                    </p>
                    <p className="mt-1 text-xs text-slate-300">{context?.foundItem?.description}</p>
                    <p className="mt-2 text-xs text-amber-200">
                      Private Observations: {context?.foundSecret || "None provided"}
                    </p>
                  </div>
                </div>

                {context?.matchSecret && (
                  <div className="space-y-3 rounded-xl border border-detective-blue/30 bg-detective-blue/5 p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-detective-cyan">
                      Confidential Verification Review
                    </h3>
                    <p className="text-xs text-slate-300">
                      <strong>Expected Traits Rubric:</strong>{" "}
                      {context.matchSecret.expectedTraitsSummary || "Manual comparison"}
                    </p>
                    {context.matchSecret.advisorySummary && (
                      <p className="text-xs text-sky-200">
                        <strong>AI Advisory ({context.matchSecret.advisoryConfidence}):</strong>{" "}
                        {context.matchSecret.advisorySummary}
                      </p>
                    )}

                    {context.matchSecret.claimantAnswers &&
                    context.matchSecret.claimantAnswers.length > 0 ? (
                      <ul className="space-y-2 border-t border-navy-700 pt-2 text-xs">
                        {context.matchSecret.claimantAnswers.map((qa) => (
                          <li key={qa.questionId} className="rounded-lg bg-navy-950/80 p-2.5">
                            <p className="font-medium text-slate-300">{qa.prompt}</p>
                            <p className="mt-1 text-white">Answer: {qa.answer}</p>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-amber-200">
                        Claimant has not submitted confidential answers yet.
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-3 border-t border-navy-800 pt-4">
                  <div>
                    <label htmlFor="admin-pickup" className="mb-1 block text-xs font-medium text-slate-300">
                      Pickup Desk / Handoff Location
                    </label>
                    <input
                      id="admin-pickup"
                      type="text"
                      className="detective-input"
                      value={pickupLocation}
                      onChange={(e) => setPickupLocation(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-notes" className="mb-1 block text-xs font-medium text-slate-300">
                      Administrator Notes
                    </label>
                    <input
                      id="admin-notes"
                      type="text"
                      className="detective-input"
                      placeholder="Optional audit note..."
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                    />
                  </div>

                  <div className="flex flex-wrap gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleDecision("approve_recovery")}
                      className="btn-primary"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Approve Recovery
                    </button>

                    <button
                      type="button"
                      disabled={
                        actionBusy || context?.recovery?.recoveryStatus !== "approved_for_pickup"
                      }
                      onClick={() => handleDecision("mark_recovered")}
                      className="btn-secondary border-emerald-500/40 text-emerald-200"
                    >
                      <PackageCheck className="h-4 w-4" aria-hidden="true" />
                      Mark Recovered
                    </button>

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleDecision("reject_match")}
                      className="btn-danger"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      Reject Match
                    </button>
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
