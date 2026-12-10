import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  EyeOff,
  FileSearch,
  Lock,
  Search,
  ShieldCheck,
  Sparkles
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/useAuth";

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-16 py-4">
      <section className="relative overflow-hidden rounded-3xl border border-navy-700/80 bg-gradient-to-br from-navy-900 via-navy-900 to-navy-800 px-6 py-12 shadow-card sm:px-12 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-detective-blue/15 blur-3xl"
        />
        <div className="relative mx-auto max-w-4xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-detective-blue/40 bg-detective-blue/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-detective-cyan">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            AI-Powered Campus Recovery Platform
          </span>

          <h1 className="mt-6 font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
            THE LOST &amp; FOUND <span className="text-detective-bright">DETECTIVE</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
            Intelligent multimodal matching for campuses and public institutions. Report lost or
            found belongings, let Gemini AI compare visual characteristics, locations, and
            timestamps, and verify ownership confidentially before administrator-approved recovery.
          </p>

          <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            {user ? (
              <>
                <Link to="/report/lost" className="btn-primary w-full px-6 py-3 text-base sm:w-auto">
                  Report Lost Item
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link to="/report/found" className="btn-secondary w-full px-6 py-3 text-base sm:w-auto">
                  Submit Found Item
                </Link>
                <Link to="/dashboard" className="btn-secondary w-full px-6 py-3 text-base sm:w-auto">
                  Go to Dashboard
                </Link>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-primary w-full px-6 py-3 text-base sm:w-auto">
                  Get Started / Sign In
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link to="/register" className="btn-secondary w-full px-6 py-3 text-base sm:w-auto">
                  Create Student Account
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="how-it-works-heading" className="space-y-6">
        <div className="text-center">
          <h2 id="how-it-works-heading" className="font-display text-2xl font-bold text-white">
            How the Detective Workflow Works
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            End-to-end automated analysis paired with strict privacy and human oversight.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <article className="detective-card p-6">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-detective-blue/15 text-detective-bright">
              <BrainCircuit className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-semibold text-white">
              1. Gemini Multimodal Analysis
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Uploaded item photographs are analyzed server-side to identify categories, colors,
              and physical traits while automatically stripping private ID numbers from public views.
            </p>
          </article>

          <article className="detective-card p-6">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-detective-cyan/15 text-detective-cyan">
              <Search className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-semibold text-white">
              2. Multi-Signal Candidate Scoring
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Reports are filtered efficiently and scored 0–100 across image cues, color, campus
              location, description context, and chronological timeline plausibility.
            </p>
          </article>

          <article className="detective-card p-6">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-semibold text-white">
              3. Confidential Verification &amp; Approval
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              AI scores never transfer items automatically. Claimants answer private verification
              questions reviewed by an administrator before recovery pickup is authorized.
            </p>
          </article>
        </div>
      </section>

      <section
        aria-labelledby="security-pillars-heading"
        className="detective-card grid gap-6 p-6 sm:grid-cols-3 sm:p-8"
      >
        <h2 id="security-pillars-heading" className="sr-only">
          Security and Privacy Guarantees
        </h2>
        <div className="flex items-start gap-3">
          <EyeOff className="mt-0.5 h-5 w-5 shrink-0 text-detective-cyan" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-white">Redacted Public Listings</h3>
            <p className="mt-1 text-xs text-slate-300">
              Private serial numbers, ID digits, and hidden markings are isolated in locked records.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-detective-cyan" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-white">Server-Enforced Security</h3>
            <p className="mt-1 text-xs text-slate-300">
              All Gemini AI calls, notifications, and admin recovery approvals execute securely on the backend.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-white">Human-in-the-Loop Recovery</h3>
            <p className="mt-1 text-xs text-slate-300">
              Every uncertain or high-scoring match requires administrator verification before handoff.
            </p>
          </div>
        </div>
      </section>

      <section className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-detective-blue/30 bg-detective-blue/10 p-6 sm:flex-row">
        <div className="flex items-center gap-3">
          <FileSearch className="h-6 w-6 text-detective-bright" aria-hidden="true" />
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Lost something on campus today?
            </h2>
            <p className="text-xs text-slate-300">
              Submit a report in under 60 seconds and receive instant notifications on potential matches.
            </p>
          </div>
        </div>
        <Link to={user ? "/report/lost" : "/auth"} className="btn-primary shrink-0">
          {user ? "Start Lost Report" : "Sign In to Report"}
        </Link>
      </section>
    </div>
  );
}
