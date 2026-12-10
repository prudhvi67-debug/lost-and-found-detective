import React, { useEffect, useId, useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, ShieldCheck } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { LoginFormSchema, RegisterFormSchema } from "../types/models";

interface AuthPageProps {
  initialMode?: "login" | "register";
}

export function AuthPage({ initialMode }: AuthPageProps) {
  const [searchParams] = useSearchParams();
  const resolvedMode =
    initialMode ?? (searchParams.get("mode") === "register" ? "register" : "login");
  const [mode, setMode] = useState<"login" | "register">(resolvedMode);

  useEffect(() => {
    setMode(resolvedMode);
  }, [resolvedMode]);

  const { login, register, isConfigured, error: authError, clearError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const formId = useId();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const redirectTo =
    ((location.state as { from?: string } | null)?.from as string | undefined) || "/dashboard";

  const switchMode = (next: "login" | "register") => {
    setMode(next);
    setFieldErrors({});
    clearError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    clearError();

    const result =
      mode === "login"
        ? LoginFormSchema.safeParse({ email, password })
        : RegisterFormSchema.safeParse({ name, email, password, confirmPassword });

    if (!result.success) {
      const errs: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    if (!isConfigured) {
      setFieldErrors({
        form: "Firebase is not configured in this environment. Set VITE_FIREBASE_* keys first."
      });
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email.trim(), password);
      } else {
        await register(name.trim(), email.trim(), password);
      }
      navigate(redirectTo, { replace: true });
    } catch {
      // Error surfaced cleanly via AuthContext
    } finally {
      setSubmitting(false);
    }
  };

  const displayedError = fieldErrors.form || authError;

  return (
    <div className="mx-auto max-w-md py-4 sm:py-6">
      <section className="detective-card p-5 sm:p-8" aria-labelledby={`${formId}-title`}>
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-detective-blue/15 text-detective-bright ring-1 ring-detective-blue/30">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 id={`${formId}-title`} className="font-display text-2xl font-bold text-white">
            {mode === "login" ? "Sign In to Detective" : "Student Registration"}
          </h1>
          <p className="mt-1 text-xs text-slate-300">
            Secured by Firebase Authentication with role-based campus access.
          </p>
        </div>

        <div
          role="group"
          aria-label="Authentication mode"
          className="mb-6 grid grid-cols-2 rounded-xl border border-navy-700 bg-navy-950 p-1"
        >
          <button
            type="button"
            aria-pressed={mode === "login"}
            onClick={() => switchMode("login")}
            className={`min-h-[44px] rounded-lg py-2 text-sm font-semibold transition-colors ${
              mode === "login" ? "bg-detective-blue text-white" : "text-slate-300 hover:text-white"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            aria-pressed={mode === "register"}
            onClick={() => switchMode("register")}
            className={`min-h-[44px] rounded-lg py-2 text-sm font-semibold transition-colors ${
              mode === "register"
                ? "bg-detective-blue text-white"
                : "text-slate-300 hover:text-white"
            }`}
          >
            Register
          </button>
        </div>

        {displayedError && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{displayedError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {mode === "register" && (
            <div>
              <label htmlFor={`${formId}-name`} className="mb-1.5 block text-sm font-medium text-slate-200">
                Full Name <span className="text-rose-400">*</span>
              </label>
              <input
                id={`${formId}-name`}
                type="text"
                autoComplete="name"
                className="detective-input"
                placeholder="e.g., Aarav Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? `${formId}-name-err` : undefined}
              />
              {fieldErrors.name && (
                <p id={`${formId}-name-err`} className="mt-1 text-xs text-rose-300">
                  {fieldErrors.name}
                </p>
              )}
            </div>
          )}

          <div>
            <label htmlFor={`${formId}-email`} className="mb-1.5 block text-sm font-medium text-slate-200">
              {mode === "register" ? "Institution Email" : "Email Address"}{" "}
              <span className="text-rose-400">*</span>
            </label>
            <input
              id={`${formId}-email`}
              type="email"
              autoComplete="email"
              className="detective-input"
              placeholder="student@institution.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? `${formId}-email-err` : undefined}
            />
            {fieldErrors.email && (
              <p id={`${formId}-email-err`} className="mt-1 text-xs text-rose-300">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor={`${formId}-pw`} className="block text-sm font-medium text-slate-200">
                Password <span className="text-rose-400">*</span>
              </label>
              {mode === "login" && (
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-detective-cyan hover:underline"
                >
                  Forgot password?
                </Link>
              )}
            </div>
            <div className="relative">
              <input
                id={`${formId}-pw`}
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                className="detective-input pr-11"
                placeholder={mode === "login" ? "Enter your password" : "Minimum 8 characters"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? `${formId}-pw-err` : undefined}
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-white"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {fieldErrors.password && (
              <p id={`${formId}-pw-err`} className="mt-1 text-xs text-rose-300">
                {fieldErrors.password}
              </p>
            )}
          </div>

          {mode === "register" && (
            <div>
              <label
                htmlFor={`${formId}-confirm`}
                className="mb-1.5 block text-sm font-medium text-slate-200"
              >
                Confirm Password <span className="text-rose-400">*</span>
              </label>
              <input
                id={`${formId}-confirm`}
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                className="detective-input"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                aria-describedby={fieldErrors.confirmPassword ? `${formId}-confirm-err` : undefined}
              />
              {fieldErrors.confirmPassword && (
                <p id={`${formId}-confirm-err`} className="mt-1 text-xs text-rose-300">
                  {fieldErrors.confirmPassword}
                </p>
              )}
            </div>
          )}

          <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {submitting
              ? mode === "login"
                ? "Signing In..."
                : "Creating Account..."
              : mode === "login"
                ? "Sign In to Account"
                : "Create Account"}
          </button>
        </form>

        <div className="mt-5 flex items-start gap-2 rounded-xl border border-navy-700 bg-navy-950/70 p-3 text-xs text-slate-300">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-detective-cyan" aria-hidden="true" />
          <p>
            New registrations receive the <strong>Student</strong> role by default. Passwords are
            handled exclusively by Firebase Authentication and never stored in Firestore.
          </p>
        </div>
      </section>
    </div>
  );
}
