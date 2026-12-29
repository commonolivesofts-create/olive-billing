import { lazy } from "react";

// Keep each page behind its route boundary so the initial shell does not
// download unrelated Settings, Masters, Invoice and Billing Plan code.
export const HomePage = lazy(() => import("../pages/reports/DashboardPage"));
export const LoginPage = lazy(() => import("../pages/auth/LoginPage"));
export const ChangePasswordPage = lazy(
  () => import("../pages/auth/ChangePasswordPage"),
);
export const SettingsPage = lazy(() => import("../pages/settings/SettingsPage"));
export const MastersPage = lazy(() => import("../pages/masters/MastersPage"));
export const InvoiceListPage = lazy(
  () => import("../pages/invoices/InvoiceListPage"),
);
export const InvoiceCreatePage = lazy(
  () => import("../pages/invoices/InvoiceCreatePage"),
);
export const InvoiceDetailPage = lazy(
  () => import("../pages/invoices/InvoiceDetailPage"),
);
export const InvoiceEditPage = lazy(
  () => import("../pages/invoices/InvoiceEditPage"),
);

export const BILLING_PLAN_ROUTE_PAGES = {
  list: lazy(() => import("../pages/billing-plans/BillingPlanListPage")),
  create: lazy(() => import("../pages/billing-plans/BillingPlanCreatePage")),
  detail: lazy(() => import("../pages/billing-plans/BillingPlanDetailPage")),
  edit: lazy(() => import("../pages/billing-plans/BillingPlanEditPage")),
} as const;

export const ReportsPage = lazy(() => import("../pages/reports/CustomerHistoryPage"));

export const PaymentsPage = lazy(() => import("../pages/payments/PaymentsPage"));
