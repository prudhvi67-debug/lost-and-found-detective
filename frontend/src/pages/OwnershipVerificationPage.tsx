import React, { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Lock, MapPin, ShieldCheck } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { ScoreMeter } from "../components/ScoreMeter";
import { RecoveryStatusBadge, VerificationStatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/useAuth";
import {
  fetchItemById,
  fetchMatchById,
  fetchRecoveryByMatchId,
  submitOwnershipVerification
} from "../services/detectiveService";
import {
  ItemReport,
  MatchCandidate,
  POTENTIAL_MATCH_DISCLAIMER,
  RecoveryRecord
} from "../types/models";

export function OwnershipVerificationPage() {
  const { matchId } = useParams<{ matchId: string }>();
  const { user, isConfigured } = useAuth();

  const [match, setMatch] = useState<MatchCandidate | null>(null);
  const [lostItem, setLostItem] = useState<ItemReport | null>(null);
  const [foundItem, setFoundItem] = useState<ItemReport | null>(null);
  const [recovery, setRecovery] = useState<RecoveryRecord | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(Boolean(matchId && isConfigured));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!matchId || !isConfigured) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const m = await fetchMatchById(matchId);
        if (!m || cancelled) {
          setMatch(null);
          setLoading(false);
          return;
        }
        setMatch(m);
        const [lItem, fItem, rec] = await Promise.all([
          fetchItemById(m.lostItemId).catch(() => null),
          fetchItemById(m.foundItemId).catch(() => null),
          fetchRecoveryByMatchId(m.matchId).catch(() => null)
        ]);
        if (!cancelled) {
          setLostItem(lItem);
          setFoundItem(fItem);
          setRecovery(rec);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to load match verification.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [matchId, isConfigured]);

  if (!matchId) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Select a match to verify ownership"
        description="Choose any potential match from your AI Match Results page to complete confidential verification."
        actionLabel="View AI Matches"
        actionTo="/matches"
      />
    );
  }

  if (loading) {
    return (
      <p role="status" className="text-sm text-slate-300">
        Loading confidential verification workspace...
      </p>
    );
  }

  if (!match) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Match record unavailable"
        description="This match does not exist or you do not have permission to access it."
        actionLabel="Back to AI Matches"
        actionTo="/matches"
      />
    );
  }

  const isClaimant = user?.userId === match.lostUserId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const payload = match.verificationQuestions.map((q) => ({
      questionId: q.id,
      answer: (answers[q.id] ?? "").trim()
    }));

    if (payload.some((p) => p.answer.length < 2)) {
      setError("Please answer every verification question with at least 2 characters.");
      return;
    }

    setSubmitting(true);
    try {
      await submitOwnershipVerification(match.matchId, payload, user?.userId);
      setSuccess(true);
      setMatch((prev) => (prev ? { ...prev, verificationStatus: "submitted_for_review" } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit verification answers.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        to="/matches"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to AI Match Results
      </Link>

      <section className="detective-card space-y-5 p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-navy-800 pb-5 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <VerificationStatusBadge status={match.verificationStatus} />
            </div>
            <h1 className="font-display text-2xl font-bold text-white">Ownership Verification</h1>
            <p className="mt-1 text-xs text-slate-300">
              {lostItem?.itemName || "Lost Report"} ↔ {foundItem?.itemName || "Found Report"}
            </p>
          </div>
          <div className="w-full sm:w-52">
            <ScoreMeter score={match.matchScore} />
          </div>
        </div>

        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-detective-blue/30 bg-detective-blue/10 p-3.5 text-xs text-slate-200"
        >
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-detective-cyan" aria-hidden="true" />
          <div>
            <p className="font-semibold text-white">Confidentiality &amp; Human Oversight</p>
            <p className="mt-0.5 text-slate-300">
              {POTENTIAL_MATCH_DISCLAIMER} Your answers below are encrypted in transit and stored
              only for administrator review — never shared publicly.
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-300">
            Detected Similarity Signals
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-200">
            {match.matchReasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>

        {recovery && (
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-white">
                Recovery Coordination
              </h2>
              <RecoveryStatusBadge status={recovery.recoveryStatus} />
            </div>
            <p className="mt-2 flex items-center gap-2 text-sm text-emerald-100">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              Pickup Desk: <strong>{recovery.pickupLocation}</strong>
            </p>
            {recovery.adminNotes && (
              <p className="mt-1.5 text-xs text-slate-200">Admin note: {recovery.adminNotes}</p>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3.5 text-sm text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {success || match.verificationStatus === "submitted_for_review" ? (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-sky-400/40 bg-sky-500/10 p-4 text-sm text-sky-100"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" aria-hidden="true" />
            <div>
              <p className="font-semibold">Confidential Verification Submitted</p>
              <p className="mt-1 text-xs text-slate-200">
                An administrator is reviewing your responses against the confidential item record.
                You will be notified as soon as recovery pickup is approved.
              </p>
            </div>
          </div>
        ) : !isClaimant ? (
          <div className="rounded-xl border border-navy-700 bg-navy-950/70 p-4 text-sm text-slate-300">
            You submitted the <strong>found</strong> report for this item. The claimant must answer
            confidential verification questions, after which an administrator will coordinate item
            recovery with you.
          </div>
        ) : match.verificationStatus === "pending_verification" ? (
          <form onSubmit={handleSubmit} className="space-y-4 border-t border-navy-800 pt-5">
            <h2 className="font-display text-lg font-semibold text-white">
              Answer Confidential Verification Questions
            </h2>

            {match.verificationQuestions.map((q, index) => (
              <div key={q.id}>
                <label
                  htmlFor={`verify-${q.id}`}
                  className="mb-1.5 block text-sm font-medium text-slate-200"
                >
                  {index + 1}. {q.prompt}
                </label>
                <textarea
                  id={`verify-${q.id}`}
                  rows={2}
                  className="detective-input"
                  placeholder="Enter your private answer..."
                  value={answers[q.id] ?? ""}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [q.id]: e.target.value
                    }))
                  }
                  required
                />
              </div>
            ))}

            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? "Submitting Confidentially..." : "Submit Verification for Admin Review"}
            </button>
          </form>
        ) : null}
      </section>
    </div>
  );
}
