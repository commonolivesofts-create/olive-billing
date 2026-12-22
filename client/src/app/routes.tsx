import { Link, Outlet, Route, Routes } from "react-router";
import AccountControls from "../components/auth/AccountControls";

import App from "../App";

import AuthGuard from "../auth/AuthGuard";
import { useAuth } from "../auth/useAuth";

import AppFooter from "../components/common/AppFooter";
import AppHeader from "../components/common/AppHeader";
import HorizontalNav from "../components/common/HorizontalNav";
import MobileNav from "../components/common/MobileNav";

import AppLayout from "../layouts/AppLayout";

import LoginPage from "../pages/auth/LoginPage";
import ChangePasswordPage from "../pages/auth/ChangePasswordPage";
import SettingsPage from "../pages/settings/SettingsPage";
import MastersPage from "../pages/masters/MastersPage";

import { ROUTE_PATHS } from "./routePaths";

function NotFoundPage() {
  return (
    <main className="ui-page flex min-h-dvh items-center justify-center bg-canvas">
      <section
        className="ui-panel w-full max-w-md p-6 text-center sm:p-8"
        aria-labelledby="not-found-title"
      >
        <p className="text-label font-medium text-muted">Error 404</p>

        <h1 id="not-found-title" className="ui-page-title mt-2">
          Page not found
        </h1>

        <p className="mt-3 text-input text-muted">
          The page you requested does not exist.
        </p>

        <Link
          to={ROUTE_PATHS.HOME}
          className="ui-button ui-button-primary mt-6"
        >
          Return to home
        </Link>
      </section>
    </main>
  );
}

function ProtectedLayout() {
  const { state } = useAuth();

  if (state.status !== "authenticated") {
    return null;
  }

  return (
    <AppLayout
      header={
        <AppHeader
          accountControls={<AccountControls />}
          navigation={<HorizontalNav />}
          mobileNavigation={<MobileNav />}
        />
      }
      footer={<AppFooter />}
    >
      <Outlet />
    </AppLayout>
  );
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route
        path={ROUTE_PATHS.LOGIN}
        element={
          <AuthGuard access="guest">
            <LoginPage />
          </AuthGuard>
        }
      />

      <Route
        element={
          <AuthGuard access="protected">
            <ProtectedLayout />
          </AuthGuard>
        }
      >
        <Route path={ROUTE_PATHS.HOME} element={<App />} />

        <Route
          path={ROUTE_PATHS.CHANGE_PASSWORD}
          element={<ChangePasswordPage />}
        />

        <Route path={ROUTE_PATHS.SETTINGS} element={<SettingsPage />} />
        <Route path={ROUTE_PATHS.MASTERS} element={<MastersPage />} />
        <Route path={ROUTE_PATHS.CUSTOMERS} element={<MastersPage />} />
      </Route>

      <Route path={ROUTE_PATHS.NOT_FOUND} element={<NotFoundPage />} />
    </Routes>
  );
}
