import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, Calendar, FileText, MapPin, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { ScoreMeter } from "../components/ScoreMeter";
import { VerificationStatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/useAuth";
import { fetchItemById, subscribeUserMatches } from "../services/detectiveService";
import {
  ItemReport,
  MatchCandidate,
  POTENTIAL_MATCH_DISCLAIMER
} from "../types/models";

function ItemComparisonPanel({
  label,
  tone,
  item,
  fallbackId
}: {
  label: string;
  tone: "lost" | "found";
  item: ItemReport | undefined;
  fallbackId: string;
}) {
  const formattedTime = item
    ? new Date(item.timestampMs).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      })
    : "Loading...";

  return (
    <div className="rounded-xl border border-navy-800 bg-navy-950/70 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p
          className={`text-xs font-semibold uppercase tracking-wide ${
            tone === "lost" ? "text-rose-300" : "text-emerald-300"
          }`}
        >
          {label}
        </p>
        {item?.category && (
          <span className="rounded-md border border-navy-700 bg-navy-900 px-2 py-0.5 text-[11px] font-medium text-slate-200">
            {item.category}
          </span>
        )}
      </div>

      <div className="h-32 overflow-hidden rounded-lg border border-navy-800 bg-navy-900">
        {item?.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={`${tone === "lost" ? "Lost" : "Found"} item: ${item.itemName}`}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 px-3 text-center text-slate-400">
            <FileText className="h-6 w-6 text-detective-blue/60" aria-hidden="true" />
            <span className="text-[11px] text-slate-300">
              No photograph uploaded (text-based match)
            </span>
          </div>
        )}
      </div>

      <div>
        <h3 className="font-medium text-white">{item?.itemName ?? fallbackId}</h3>
        {item && (
          <p className="mt-1 text-xs text-slate-300">
            Colour: <span className="text-white">{item.color}</span>
            {item.brand ? ` • Brand: ${item.brand}` : ""}
          </p>
        )}
      </div>

      {item?.aiCharacteristics && item.aiCharacteristics.length > 0 && (
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Visible Non-Private Traits
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {item.aiCharacteristics.slice(0, 4).map((trait) => (
              <li
                key={trait}
                className="rounded-md bg-detective-blue/10 px-2 py-0.5 text-[11px] text-detective-bright"
              >
                {trait}
              </li>
            ))}
          </ul>
        </div>
      )}

      <dl className="space-y-1 border-t border-navy-800 pt-2.5 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-detective-cyan" aria-hidden="true" />
          <dt className="sr-only">Location</dt>
          <dd>{item?.location ?? "Loading location..."}</dd>
        </div>
        <div className="flex items-center gap-2">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-detective-cyan" aria-hidden="true" />
          <dt className="sr-only">Date and time</dt>
          <dd>{formattedTime}</dd>
        </div>
      </dl>
    </div>
  );
}

export function MatchResultsPage() {
  const { user, isConfigured } = useAuth();
  const [matches, setMatches] = useState<MatchCandidate[]>([]);
  const [itemsById, setItemsById] = useState<Record<string, ItemReport>>({});
  const [loading, setLoading] = useState(isConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !isConfigured) {
      setLoading(false);
      return;
    }

    const unsub = subscribeUserMatches(
      user.userId,
      async (list) => {
        setMatches(list);
        setLoading(false);

        const neededIds = new Set<string>();
        for (const m of list) {
          neededIds.add(m.lostItemId);
          neededIds.add(m.foundItemId);
        }

        const fetchedEntries = await Promise.all(
          Array.from(neededIds).map(async (id) => {
            const item = await fetchItemById(id).catch(() => null);
            return [id, item] as const;
          })
        );

        const map: Record<string, ItemReport> = {};
        for (const [id, item] of fetchedEntries) {
          if (item) map[id] = item;
        }
        setItemsById(map);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [user, isConfigured]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">AI Match Results</h1>
        <p className="mt-1 text-sm text-slate-300">
          Candidate matches identified by Gemini across description, category, colour, location,
          and timeline comparisons.
        </p>
      </div>

      <div
        role="note"
        className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100"
      >
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
        <p>{POTENTIAL_MATCH_DISCLAIMER}</p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <p role="status" className="text-sm text-slate-300">
          Fetching potential matches from Firestore...
        </p>
      ) : matches.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No potential matches found yet"
          description="Our AI detective evaluates new lost and found reports against yours. Check back soon or browse active campus reports."
          actionLabel="Browse Campus Items"
          actionTo="/browse"
        />
      ) : (
        <div className="space-y-6">
          {matches.map((match) => {
            const lostItem = itemsById[match.lostItemId];
            const foundItem = itemsById[match.foundItemId];
            const isClaimant = match.lostUserId === user?.userId;

            return (
              <article key={match.matchId} className="detective-card p-6">
                <div className="flex flex-col justify-between gap-4 border-b border-navy-800 pb-4 sm:flex-row sm:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <VerificationStatusBadge status={match.verificationStatus} />
                      {match.aiFallback && (
                        <span className="rounded-full border border-slate-500/40 bg-slate-600/20 px-2.5 py-0.5 text-xs text-slate-200">
                          Heuristic Text Match
                        </span>
                      )}
                      {match.needsAdminReview && (
                        <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-xs text-sky-200">
                          Admin Review Flagged
                        </span>
                      )}
                    </div>
                    <h2 className="break-words font-display text-lg font-semibold text-white">
                      {lostItem?.itemName || "Lost Item"} ↔ {foundItem?.itemName || "Found Item"}
                    </h2>
                  </div>

                  <div className="w-full sm:w-56">
                    <ScoreMeter score={match.matchScore} />
                  </div>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <ItemComparisonPanel
                    label={`Lost Report ${isClaimant ? "(Yours)" : ""}`}
                    tone="lost"
                    item={lostItem}
                    fallbackId={match.lostItemId}
                  />
                  <ItemComparisonPanel
                    label={`Found Report ${!isClaimant ? "(Yours)" : ""}`}
                    tone="found"
                    item={foundItem}
                    fallbackId={match.foundItemId}
                  />
                </div>

                <div className="mt-4 rounded-xl border border-navy-800 bg-navy-950/50 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-300">
                    Reasons for Suggested Potential Match
                  </h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-200">
                    {match.matchReasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 flex flex-col items-stretch justify-between gap-3 border-t border-navy-800 pt-4 sm:flex-row sm:flex-wrap sm:items-center">
                  <p className="text-xs text-slate-400">{match.disclaimer}</p>
                  <Link to={`/verify/${match.matchId}`} className="btn-primary w-full sm:w-auto">
                    {isClaimant && match.verificationStatus === "pending_verification"
                      ? "Verify Ownership"
                      : "View Verification"}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
