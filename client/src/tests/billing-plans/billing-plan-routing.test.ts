import { isValidElement } from "react";
import { createRoutesFromChildren, matchRoutes } from "react-router";
import { describe, expect, it } from "vitest";

import AppRoutes from "../../app/routes";
import AuthGuard from "../../auth/AuthGuard";
import { BILLING_PLAN_ROUTE_PAGES } from "../../app/routePages";

import { ROUTE_PATHS } from "../../app/routePaths";
import { NAVIGATION_ITEMS } from "../../app/navigation";

describe("Step 9H billing plan route wiring", () => {
  it("declares list, create, detail and edit paths", () => {
    expect(ROUTE_PATHS.BILLING_PLANS).toBe("/billing-plans");
    expect(ROUTE_PATHS.CREATE_BILLING_PLAN).toBe("/billing-plans/new");
    expect(ROUTE_PATHS.BILLING_PLAN_DETAIL).toBe("/billing-plans/:id");
    expect(ROUTE_PATHS.BILLING_PLAN_EDIT).toBe("/billing-plans/:id/edit");
  });

  it("defines four distinct billing plan routes", () => {
    const paths = [
      ROUTE_PATHS.BILLING_PLANS,
      ROUTE_PATHS.CREATE_BILLING_PLAN,
      ROUTE_PATHS.BILLING_PLAN_DETAIL,
      ROUTE_PATHS.BILLING_PLAN_EDIT,
    ];

    expect(new Set(paths).size).toBe(4);
    expect(paths.every((path) => path.startsWith("/billing-plans"))).toBe(true);
  });

  it("matches all four Billing Plan pages beneath the protected layout", () => {
    const routes = createRoutesFromChildren(AppRoutes().props.children);
    const cases = [
      ["/billing-plans", BILLING_PLAN_ROUTE_PAGES.list],
      ["/billing-plans/new", BILLING_PLAN_ROUTE_PAGES.create],
      ["/billing-plans/plan-123", BILLING_PLAN_ROUTE_PAGES.detail],
      ["/billing-plans/plan-123/edit", BILLING_PLAN_ROUTE_PAGES.edit],
    ] as const;

    for (const [url, page] of cases) {
      const matches = matchRoutes(routes, url);
      expect(matches, `No route matched ${url}`).not.toBeNull();
      expect(matches).toHaveLength(2);
      const parent = matches?.[0].route.element;
      const leaf = matches?.[1].route.element;
      expect(isValidElement(parent)).toBe(true);
      expect(isValidElement(leaf)).toBe(true);
      if (!isValidElement(parent) || !isValidElement(leaf)) {
        throw new Error(`Invalid route elements for ${url}`);
      }
      expect(parent.type).toBe(AuthGuard);
      expect(parent.props).toMatchObject({ access: "protected" });
      expect(leaf.type).toBe(page);
      expect((leaf.type as { $$typeof?: symbol }).$$typeof).toBe(
        Symbol.for("react.lazy"),
      );
    }
  });

  it("enables Billing Plans in shared navigation", () => {
    const item = NAVIGATION_ITEMS.find((entry) => entry.id === "billing-plans");

    expect(item).toBeDefined();
    expect(item?.enabled).toBe(true);
    expect(item?.path).toBe(ROUTE_PATHS.BILLING_PLANS);
  });
});
