import React, { useId, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { ForgotPasswordSchema } from "../types/models";

export function ForgotPasswordPage() {
  const { requestPasswordReset, isConfigured } = useAuth();
  const formId = useId();
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);

    const parsed = ForgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "Enter a valid email address.");
      return;
    }
    setFieldError(null);

    if (!isConfigured) {
      setSubmitError("Firebase is not configured in this environment.");
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordReset(parsed.data.email);
      setSent(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Unable to send password reset email.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <Link
        to="/login"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Sign In
      </Link>

      <section className="detective-card p-6 sm:p-8" aria-labelledby={`${formId}-title`}>
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-detective-blue/15 text-detective-bright ring-1 ring-detective-blue/30">
            <KeyRound className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 id={`${formId}-title`} className="font-display text-2xl font-bold text-white">
            Forgot Password
          </h1>
          <p className="mt-1 text-xs text-slate-300">
            Enter your institution email to receive a Firebase password reset link.
          </p>
        </div>

        {sent ? (
          <div
            role="status"
            className="space-y-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-100"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
              <p>
                If an account is registered for <strong>{email.trim()}</strong>, password reset
                instructions have been sent. Check your inbox and spam folder.
              </p>
            </div>
            <Link to="/login" className="btn-primary w-full">
              Return to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <div>
              <label htmlFor={`${formId}-email`} className="mb-1.5 block text-sm font-medium text-slate-200">
                Institution Email <span className="text-rose-400">*</span>
              </label>
              <input
                id={`${formId}-email`}
                type="email"
                autoComplete="email"
                className="detective-input"
                placeholder="student@institution.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(fieldError)}
                aria-describedby={fieldError ? `${formId}-err` : undefined}
              />
              {fieldError && (
                <p id={`${formId}-err`} className="mt-1 text-xs text-rose-300">
                  {fieldError}
                </p>
              )}
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {submitting ? "Sending Reset Link..." : "Send Password Reset Link"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
