import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import { AuthPage } from "./pages/AuthPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { LandingPage } from "./pages/LandingPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { StudentDashboardPage } from "./pages/StudentDashboardPage";

const ReportLostPage = lazy(() =>
  import("./pages/ReportLostPage").then((m) => ({ default: m.ReportLostPage }))
);
const ReportFoundPage = lazy(() =>
  import("./pages/ReportFoundPage").then((m) => ({ default: m.ReportFoundPage }))
);
const BrowseItemsPage = lazy(() =>
  import("./pages/BrowseItemsPage").then((m) => ({ default: m.BrowseItemsPage }))
);
const MyReportsPage = lazy(() =>
  import("./pages/MyReportsPage").then((m) => ({ default: m.MyReportsPage }))
);
const MatchResultsPage = lazy(() =>
  import("./pages/MatchResultsPage").then((m) => ({ default: m.MatchResultsPage }))
);
const OwnershipVerificationPage = lazy(() =>
  import("./pages/OwnershipVerificationPage").then((m) => ({ default: m.OwnershipVerificationPage }))
);
const AdminDashboardPage = lazy(() =>
  import("./pages/AdminDashboardPage").then((m) => ({ default: m.AdminDashboardPage }))
);

function RouteFallback() {
  return (
    <div role="status" aria-live="polite" className="py-12 text-center text-sm text-slate-300">
      Loading view...
    </div>
  );
}

export function AppRoutes() {
  return (
    <AppShell>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/login" element={<AuthPage initialMode="login" />} />
          <Route path="/register" element={<AuthPage initialMode="register" />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <StudentDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/report/lost"
            element={
              <ProtectedRoute>
                <ReportLostPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/report/found"
            element={
              <ProtectedRoute>
                <ReportFoundPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/browse"
            element={
              <ProtectedRoute>
                <BrowseItemsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-reports"
            element={
              <ProtectedRoute>
                <MyReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/matches"
            element={
              <ProtectedRoute>
                <MatchResultsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/verify"
            element={
              <ProtectedRoute>
                <OwnershipVerificationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/verify/:matchId"
            element={
              <ProtectedRoute>
                <OwnershipVerificationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute requireAdmin>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
