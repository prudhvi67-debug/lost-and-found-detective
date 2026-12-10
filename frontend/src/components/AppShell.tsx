import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bell,
  FileSearch,
  FolderKanban,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  PlusCircle,
  Search,
  ShieldCheck,
  Sparkles,
  X
} from "lucide-react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { subscribeUserNotifications } from "../services/detectiveService";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  authRequired?: boolean;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, authRequired: true },
  { to: "/report/lost", label: "Report Lost", icon: PlusCircle, authRequired: true },
  { to: "/report/found", label: "Report Found", icon: FileSearch, authRequired: true },
  { to: "/browse", label: "Browse Items", icon: Search, authRequired: true },
  { to: "/my-reports", label: "My Reports", icon: FolderKanban, authRequired: true },
  { to: "/matches", label: "AI Matches", icon: Sparkles, authRequired: true },
  { to: "/admin", label: "Admin", icon: ShieldCheck, authRequired: true, adminOnly: true }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, isConfigured, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!user || !isConfigured) {
      setUnreadCount(0);
      return;
    }
    try {
      const unsub = subscribeUserNotifications(
        user.userId,
        (items) => setUnreadCount(items.filter((n) => !n.read).length),
        () => setUnreadCount(0)
      );
      return () => unsub();
    } catch {
      return undefined;
    }
  }, [user, isConfigured]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const visibleLinks = NAV_ITEMS.filter((item) => {
    if (item.authRequired && !user) return false;
    if (item.adminOnly && !isAdmin) return false;
    return true;
  });

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-navy-950 via-navy-900 to-navy-950 text-slate-100">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-navy-800/90 bg-navy-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-3">
          <Link
            to={user ? "/dashboard" : "/"}
            className="flex min-w-0 items-center gap-2 rounded-xl py-1 pr-1 focus-visible:outline-none sm:gap-2.5 sm:pr-2"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-detective-blue/20 text-detective-bright ring-1 ring-detective-blue/40">
              <Search className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="truncate font-display text-xs font-bold tracking-wide text-white sm:text-base">
              THE LOST &amp; FOUND <span className="text-detective-cyan">DETECTIVE</span>
            </span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
            {visibleLinks.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-detective-blue/20 text-white ring-1 ring-detective-blue/50"
                      : "text-slate-300 hover:bg-navy-800 hover:text-white"
                  }`
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            {user ? (
              <>
                <Link
                  to="/dashboard#notifications"
                  aria-label={`Notifications (${unreadCount} unread)`}
                  className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl border border-navy-700 bg-navy-900 text-slate-200 hover:border-detective-blue/60 hover:text-white"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-detective-blue px-1 text-[11px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </Link>
                <span className="hidden items-center gap-2 rounded-xl border border-navy-700 bg-navy-900 px-3 py-1.5 text-xs text-slate-200 md:inline-flex">
                  <span className="font-semibold text-white">{user.name}</span>
                  <span className="rounded bg-detective-blue/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-detective-cyan">
                    {user.role}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-secondary hidden sm:inline-flex"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out
                </button>
              </>
            ) : (
              <Link to="/auth" className="btn-primary px-3 py-2 text-xs sm:px-4 sm:py-2.5 sm:text-sm">
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Sign In
              </Link>
            )}

            <button
              type="button"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-navy-700 bg-navy-900 text-slate-200 lg:hidden"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            id="mobile-nav-drawer"
            aria-label="Mobile navigation"
            className="border-t border-navy-800 bg-navy-950 px-4 py-3 lg:hidden"
          >
            <div className="flex flex-col gap-1.5">
              {visibleLinks.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium ${
                      isActive ? "bg-detective-blue/20 text-white" : "text-slate-300 hover:bg-navy-800"
                    }`
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {label}
                </NavLink>
              ))}
              {!user && (
                <>
                  <NavLink
                    to="/"
                    className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-navy-800"
                  >
                    Home
                  </NavLink>
                  <NavLink
                    to="/login"
                    className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-navy-800"
                  >
                    Sign In
                  </NavLink>
                  <NavLink
                    to="/register"
                    className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-navy-800"
                  >
                    Create Student Account
                  </NavLink>
                </>
              )}
              {user && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-2 flex min-h-[44px] items-center gap-2 rounded-xl border border-navy-700 px-3 py-2.5 text-left text-sm font-medium text-rose-200 hover:bg-navy-800"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out ({user.name})
                </button>
              )}
            </div>
          </nav>
        )}
      </header>

      {!isConfigured && (
        <div
          role="status"
          className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-center text-xs text-amber-200"
        >
          <AlertTriangle className="mr-1.5 inline h-4 w-4 align-text-bottom" aria-hidden="true" />
          Firebase web environment variables are not configured yet. Add{" "}
          <code className="rounded bg-navy-950 px-1.5 py-0.5 text-amber-100">frontend/.env.local</code>{" "}
          to connect live authentication, Firestore, Storage, and Gemini Functions.
        </div>
      )}

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>

      <footer className="border-t border-navy-800/80 bg-navy-950/90 py-6 text-xs text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
          <p>
            <strong className="text-slate-200">THE LOST &amp; FOUND DETECTIVE</strong> — AI-Assisted Campus Recovery
          </p>
          <p>Powered by Gemini AI &amp; Google Firebase. Potential matches always require human admin approval.</p>
        </div>
      </footer>
    </div>
  );
}
