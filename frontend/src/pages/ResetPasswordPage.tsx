import React, { useEffect, useId, useState } from "react";
import { AlertCircle, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import {
  confirmResetWithNewPassword,
  mapAuthErrorMessage,
  verifyResetActionCode
} from "../services/authService";
import { ResetPasswordSchema } from "../types/models";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const oobCode = searchParams.get("oobCode") ?? "";
  const { isConfigured } = useAuth();
  const formId = useId();

  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [checkingCode, setCheckingCode] = useState(Boolean(oobCode && isConfigured));
  const [codeError, setCodeError] = useState<string | null>(
    !oobCode ? "No password reset token found. Request a fresh link from Forgot Password." : null
  );

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (!oobCode || !isConfigured) {
      setCheckingCode(false);
      return;
    }

    let cancelled = false;
    verifyResetActionCode(oobCode)
      .then((email) => {
        if (!cancelled) {
          setVerifiedEmail(email);
          setCheckingCode(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setCodeError(mapAuthErrorMessage(err));
          setCheckingCode(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [oobCode, isConfigured]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);

    const parsed = ResetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});

    setSubmitting(true);
    try {
      await confirmResetWithNewPassword(oobCode, parsed.data.password);
      setCompleted(true);
    } catch (err) {
      setSubmitError(mapAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <section className="detective-card p-6 sm:p-8" aria-labelledby={`${formId}-title`}>
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-detective-blue/15 text-detective-bright ring-1 ring-detective-blue/30">
            <KeyRound className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 id={`${formId}-title`} className="font-display text-2xl font-bold text-white">
            Reset Password
          </h1>
          {verifiedEmail && (
            <p className="mt-1 text-xs text-slate-300">
              Setting a new password for <strong>{verifiedEmail}</strong>
            </p>
          )}
        </div>

        {checkingCode ? (
          <div role="status" className="flex items-center justify-center gap-2 py-6 text-sm text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Verifying password reset link...
          </div>
        ) : completed ? (
          <div
            role="status"
            className="space-y-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-100"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
              <p>Your password has been updated. You can now sign in with your new password.</p>
            </div>
            <Link to="/login" className="btn-primary w-full">
              Sign In
            </Link>
          </div>
        ) : codeError ? (
          <div className="space-y-4">
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3.5 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{codeError}</span>
            </div>
            <Link to="/forgot-password" className="btn-primary w-full">
              Request New Reset Link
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
              <label htmlFor={`${formId}-pw`} className="mb-1.5 block text-sm font-medium text-slate-200">
                New Password <span className="text-rose-400">*</span>
              </label>
              <input
                id={`${formId}-pw`}
                type="password"
                autoComplete="new-password"
                className="detective-input"
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
              />
              {fieldErrors.password && (
                <p className="mt-1 text-xs text-rose-300">{fieldErrors.password}</p>
              )}
            </div>

            <div>
              <label
                htmlFor={`${formId}-confirm`}
                className="mb-1.5 block text-sm font-medium text-slate-200"
              >
                Confirm New Password <span className="text-rose-400">*</span>
              </label>
              <input
                id={`${formId}-confirm`}
                type="password"
                autoComplete="new-password"
                className="detective-input"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
              />
              {fieldErrors.confirmPassword && (
                <p className="mt-1 text-xs text-rose-300">{fieldErrors.confirmPassword}</p>
              )}
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {submitting ? "Updating Password..." : "Update Password"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
