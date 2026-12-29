import { ROUTE_PATHS } from "./routePaths";

export type NavigationItem = Readonly<{
  id: string;
  label: string;
}> &
  (
    | Readonly<{
        enabled: true;
        path: string;
      }>
    | Readonly<{
        enabled: false;
        path: null;
      }>
  );

export const NAVIGATION_ITEMS = [
  {
    id: "dashboard",
    label: "Dashboard",
    path: ROUTE_PATHS.HOME,
    enabled: true,
  },
  {
    id: "customers",
    label: "Customers",
    path: ROUTE_PATHS.CUSTOMERS,
    enabled: true,
  },
  {
    id: "invoices",
    label: "Invoices",
    path: ROUTE_PATHS.INVOICES,
    enabled: true,
  },
  {
    id: "billing-plans",
    label: "Billing Plans",
    path: ROUTE_PATHS.BILLING_PLANS,
    enabled: true,
  },
  {
    id: "payments",
    label: "Payments",
    path: ROUTE_PATHS.PAYMENTS,
    enabled: true,
  },
  {
    id: "masters",
    label: "Masters",
    path: ROUTE_PATHS.MASTERS,
    enabled: true,
  },
  {
    id: "reports",
    label: "Reports",
    path: ROUTE_PATHS.REPORTS,
    enabled: true,
  },
  {
    id: "settings",
    label: "Settings",
    path: ROUTE_PATHS.SETTINGS,
    enabled: true,
  },
] as const satisfies readonly NavigationItem[];
