import { Suspense } from "react";
import { Link, Outlet, Route, Routes } from "react-router";
import AccountControls from "../components/auth/AccountControls";

import AuthGuard from "../auth/AuthGuard";
import { useAuth } from "../auth/useAuth";

import AppFooter from "../components/common/AppFooter";
import AppHeader from "../components/common/AppHeader";
import HorizontalNav from "../components/common/HorizontalNav";
import MobileNav from "../components/common/MobileNav";

import AppLayout from "../layouts/AppLayout";

import {
  BILLING_PLAN_ROUTE_PAGES,
  ChangePasswordPage,
  HomePage,
  ReportsPage,
  PaymentsPage,
  InvoiceCreatePage,
  InvoiceDetailPage,
  InvoiceEditPage,
  InvoiceListPage,
  LoginPage,
  MastersPage,
  SettingsPage,
} from "./routePages";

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
      <Suspense
        fallback={
          <main role="status" aria-live="polite" className="ui-page p-6">
            Loading page…
          </main>
        }
      >
        <Outlet />
      </Suspense>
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
            <Suspense
              fallback={
                <main role="status" aria-live="polite" className="ui-page p-6">
                  Loading page…
                </main>
              }
            >
              <LoginPage />
            </Suspense>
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
        <Route path={ROUTE_PATHS.HOME} element={<HomePage />} />
        <Route path={ROUTE_PATHS.PAYMENTS} element={<PaymentsPage />} />
        <Route path={ROUTE_PATHS.PAYMENT_DETAIL} element={<PaymentsPage />} />
        <Route path={ROUTE_PATHS.REPORTS} element={<ReportsPage />} />

        <Route
          path={ROUTE_PATHS.CHANGE_PASSWORD}
          element={<ChangePasswordPage />}
        />

        <Route path={ROUTE_PATHS.SETTINGS} element={<SettingsPage />} />
        <Route path={ROUTE_PATHS.MASTERS} element={<MastersPage />} />
        <Route path={ROUTE_PATHS.CUSTOMERS} element={<MastersPage />} />
        <Route path={ROUTE_PATHS.INVOICES} element={<InvoiceListPage />} />
        <Route
          path={ROUTE_PATHS.CREATE_INVOICE}
          element={<InvoiceCreatePage />}
        />
        <Route
          path={ROUTE_PATHS.INVOICE_DETAIL}
          element={<InvoiceDetailPage />}
        />
        <Route path={ROUTE_PATHS.INVOICE_EDIT} element={<InvoiceEditPage />} />
        <Route
          path={ROUTE_PATHS.BILLING_PLANS}
          element={<BILLING_PLAN_ROUTE_PAGES.list />}
        />
        <Route
          path={ROUTE_PATHS.CREATE_BILLING_PLAN}
          element={<BILLING_PLAN_ROUTE_PAGES.create />}
        />
        <Route
          path={ROUTE_PATHS.BILLING_PLAN_DETAIL}
          element={<BILLING_PLAN_ROUTE_PAGES.detail />}
        />
        <Route
          path={ROUTE_PATHS.BILLING_PLAN_EDIT}
          element={<BILLING_PLAN_ROUTE_PAGES.edit />}
        />
      </Route>

      <Route path={ROUTE_PATHS.NOT_FOUND} element={<NotFoundPage />} />
    </Routes>
  );
}
