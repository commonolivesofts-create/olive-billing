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
    path: null,
    enabled: false,
  },
  {
    id: "billing-plans",
    label: "Billing Plans",
    path: null,
    enabled: false,
  },
  {
    id: "payments",
    label: "Payments",
    path: null,
    enabled: false,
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
    path: null,
    enabled: false,
  },
  {
    id: "settings",
    label: "Settings",
    path: ROUTE_PATHS.SETTINGS,
    enabled: true,
  },
] as const satisfies readonly NavigationItem[];
