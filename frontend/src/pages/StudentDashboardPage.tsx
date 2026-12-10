import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Bell,
  CheckCheck,
  Clock,
  FileSearch,
  FolderKanban,
  Loader2,
  PackageCheck,
  PlusCircle,
  ShieldCheck,
  Sparkles
} from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { ScoreMeter } from "../components/ScoreMeter";
import {
  AiStatusBadge,
  ItemStatusBadge,
  RecoveryStatusBadge,
  ReportTypeBadge,
  VerificationStatusBadge
} from "../components/StatusBadge";
import { useAuth } from "../context/useAuth";
import {
  markAllNotificationsRead,
  markNotificationRead,
  subscribeUserItems,
  subscribeUserMatches,
  subscribeUserNotifications,
  subscribeUserRecoveries
} from "../services/detectiveService";
import type {
  AppNotification,
  ItemReport,
  MatchCandidate,
  RecoveryRecord
} from "../types/models";

export function StudentDashboardPage() {
  const { user, isAdmin, isConfigured } = useAuth();
  const [items, setItems] = useState<ItemReport[]>([]);
  const [matches, setMatches] = useState<MatchCandidate[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [recoveries, setRecoveries] = useState<RecoveryRecord[]>([]);
  const [loading, setLoading] = useState(Boolean(user && isConfigured));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !isConfigured) {
      setLoading(false);
      return;
    }

    let settled = 0;
    const markSettled = () => {
      settled += 1;
      if (settled >= 4) setLoading(false);
    };
    const onErr = (err: Error) => {
      setError(err.message);
      setLoading(false);
    };

    const unsubItems = subscribeUserItems(
      user.userId,
      (data) => {
        setItems(data);
        markSettled();
      },
      onErr
    );
    const unsubMatches = subscribeUserMatches(
      user.userId,
      (data) => {
        setMatches(data);
        markSettled();
      },
      onErr
    );
    const unsubNotifs = subscribeUserNotifications(
      user.userId,
      (data) => {
        setNotifications(data);
        markSettled();
      },
      onErr
    );
    const unsubRecoveries = subscribeUserRecoveries(
      user.userId,
      (data) => {
        setRecoveries(data);
        markSettled();
      },
      onErr
    );

    return () => {
      unsubItems();
      unsubMatches();
      unsubNotifs();
      unsubRecoveries();
    };
  }, [user, isConfigured]);

  const myLostReports = useMemo(
    () => items.filter((i) => i.reportType === "lost"),
    [items]
  );
  const myFoundReports = useMemo(
    () => items.filter((i) => i.reportType === "found"),
    [items]
  );
  const recentlyUpdated = useMemo(
    () =>
      [...items]
        .sort((a, b) => (b.updatedAtMs ?? b.createdAtMs) - (a.updatedAtMs ?? a.createdAtMs))
        .slice(0, 5),
    [items]
  );

  const unreadNotifications = notifications.filter((n) => !n.read);

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Welcome back, {user?.name}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Manage your lost and found reports, inspect Gemini text matches, and track item recovery.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link to="/report/lost" className="btn-primary">
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Report Lost Item
          </Link>
          <Link to="/report/found" className="btn-secondary">
            <FileSearch className="h-4 w-4" aria-hidden="true" />
            Report Found Item
          </Link>
          {isAdmin && (
            <Link to="/admin" className="btn-secondary border-detective-cyan/40 text-detective-cyan">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Admin Dashboard
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div role="status" className="detective-card flex items-center gap-2 p-6 text-sm text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading your Firestore dashboard feeds...
        </div>
      ) : (
        <>
          <section aria-label="Activity summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="detective-card p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                <span>My Lost Reports</span>
                <FolderKanban className="h-4 w-4 text-rose-300" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-white">
                {myLostReports.length}
              </p>
            </div>

            <div className="detective-card p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                <span>My Found Reports</span>
                <FileSearch className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-white">
                {myFoundReports.length}
              </p>
            </div>

            <div className="detective-card p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                <span>Potential Matches</span>
                <Sparkles className="h-4 w-4 text-detective-cyan" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-white">{matches.length}</p>
            </div>

            <div className="detective-card p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                <span>Recoveries Active / Done</span>
                <PackageCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-white">{recoveries.length}</p>
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section aria-labelledby="lost-reports-heading" className="detective-card p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 id="lost-reports-heading" className="font-display text-lg font-semibold text-white">
                  My Lost Reports
                </h2>
                <Link to="/my-reports" className="text-xs font-semibold text-detective-cyan hover:underline">
                  Manage all
                </Link>
              </div>
              {myLostReports.length === 0 ? (
                <EmptyState
                  icon={FolderKanban}
                  title="No lost reports"
                  description="You haven't reported any lost belongings yet."
                  actionLabel="Report Lost Item"
                  actionTo="/report/lost"
                />
              ) : (
                <ul className="space-y-3">
                  {myLostReports.slice(0, 4).map((item) => (
                    <li
                      key={item.itemId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-navy-800 bg-navy-950/70 p-3.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{item.itemName}</p>
                        <p className="truncate text-xs text-slate-400">
                          {item.category} • {item.location}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <ItemStatusBadge status={item.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="found-reports-heading" className="detective-card p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 id="found-reports-heading" className="font-display text-lg font-semibold text-white">
                  My Found Reports
                </h2>
                <Link to="/my-reports" className="text-xs font-semibold text-detective-cyan hover:underline">
                  Manage all
                </Link>
              </div>
              {myFoundReports.length === 0 ? (
                <EmptyState
                  icon={FileSearch}
                  title="No found reports"
                  description="Found an unattended item on campus? Submit a report to help locate its owner."
                  actionLabel="Report Found Item"
                  actionTo="/report/found"
                />
              ) : (
                <ul className="space-y-3">
                  {myFoundReports.slice(0, 4).map((item) => (
                    <li
                      key={item.itemId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-navy-800 bg-navy-950/70 p-3.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{item.itemName}</p>
                        <p className="truncate text-xs text-slate-400">
                          {item.category} • {item.location}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <ItemStatusBadge status={item.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section aria-labelledby="recent-updates-heading" className="detective-card p-6">
              <div className="mb-4 flex items-center gap-2">
                <Clock className="h-4 w-4 text-detective-cyan" aria-hidden="true" />
                <h2 id="recent-updates-heading" className="font-display text-lg font-semibold text-white">
                  Recently Updated Reports
                </h2>
              </div>
              {recentlyUpdated.length === 0 ? (
                <EmptyState
                  icon={Clock}
                  title="No recent report updates"
                  description="Status changes and Gemini analysis updates for your reports appear here."
                />
              ) : (
                <ul className="space-y-3">
                  {recentlyUpdated.map((item) => (
                    <li
                      key={item.itemId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-navy-800 bg-navy-950/70 p-3.5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <ReportTypeBadge type={item.reportType} />
                          <span className="text-sm font-semibold text-white">{item.itemName}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                          Updated{" "}
                          {new Date(item.updatedAtMs ?? item.createdAtMs).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <AiStatusBadge status={item.aiStatus} />
                        <ItemStatusBadge status={item.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="recovery-status-heading" className="detective-card p-6">
              <div className="mb-4 flex items-center gap-2">
                <PackageCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <h2 id="recovery-status-heading" className="font-display text-lg font-semibold text-white">
                  Item Recovery Status
                </h2>
              </div>
              {recoveries.length === 0 ? (
                <EmptyState
                  icon={PackageCheck}
                  title="No active recoveries"
                  description="Once an administrator approves your ownership verification, pickup instructions and recovery progress display here."
                />
              ) : (
                <ul className="space-y-3">
                  {recoveries.map((rec) => (
                    <li
                      key={rec.recoveryId}
                      className="rounded-xl border border-navy-800 bg-navy-950/70 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <RecoveryStatusBadge status={rec.recoveryStatus} />
                        <Link
                          to={`/verify/${rec.matchId}`}
                          className="text-xs font-semibold text-detective-cyan hover:underline"
                        >
                          View details →
                        </Link>
                      </div>
                      <p className="mt-2 text-xs text-slate-200">
                        Pickup Location: <strong>{rec.pickupLocation}</strong>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            <section
              id="notifications"
              aria-labelledby="notifications-heading"
              className="detective-card min-w-0 p-4 sm:p-6 lg:col-span-3"
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 id="notifications-heading" className="font-display text-lg font-semibold text-white">
                  Notifications &amp; Alerts
                </h2>
                {unreadNotifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllNotificationsRead(notifications)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-navy-600 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-navy-800"
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark all read
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <EmptyState
                  icon={Bell}
                  title="No notifications yet"
                  description="When Gemini detects a potential match or an administrator updates a verification request, alerts appear here automatically."
                />
              ) : (
                <ul className="space-y-3">
                  {notifications.slice(0, 8).map((n) => (
                    <li
                      key={n.notificationId}
                      className={`rounded-xl border p-4 transition-colors ${
                        n.read
                          ? "border-navy-800 bg-navy-950/50 text-slate-300"
                          : "border-detective-blue/40 bg-detective-blue/10 text-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold">{n.title}</p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-300">{n.message}</p>
                        </div>
                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => markNotificationRead(n.notificationId)}
                            className="shrink-0 rounded-lg border border-detective-blue/40 px-2 py-1 text-[11px] font-medium text-detective-bright hover:bg-detective-blue/20"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                      {n.matchId && (
                        <div className="mt-2">
                          <Link
                            to={`/verify/${n.matchId}`}
                            className="text-xs font-semibold text-detective-cyan hover:underline"
                          >
                            Open match verification →
                          </Link>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="recent-matches-heading"
              className="detective-card min-w-0 p-4 sm:p-6 lg:col-span-2"
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 id="recent-matches-heading" className="font-display text-lg font-semibold text-white">
                  Potential Matches
                </h2>
                <Link to="/matches" className="text-xs font-semibold text-detective-cyan hover:underline">
                  View all
                </Link>
              </div>

              {matches.length === 0 ? (
                <EmptyState
                  icon={Sparkles}
                  title="No matches detected yet"
                  description="Submit a lost or found report so Gemini can compare attributes across campus items."
                  actionLabel="Browse Items"
                  actionTo="/browse"
                />
              ) : (
                <div className="space-y-4">
                  {matches.slice(0, 4).map((m) => (
                    <article
                      key={m.matchId}
                      className="space-y-3 rounded-xl border border-navy-700/80 bg-navy-950/70 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <VerificationStatusBadge status={m.verificationStatus} />
                        <Link
                          to={`/verify/${m.matchId}`}
                          className="text-xs font-semibold text-detective-bright hover:underline"
                        >
                          Inspect
                        </Link>
                      </div>
                      <ScoreMeter score={m.matchScore} />
                      {m.matchReasons[0] && (
                        <p className="text-xs text-slate-300">{m.matchReasons[0]}</p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
