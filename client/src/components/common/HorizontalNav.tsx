import { NavLink } from "react-router";

import { NAVIGATION_ITEMS, type NavigationItem } from "../../app/navigation";

const navigationItems: readonly NavigationItem[] = NAVIGATION_ITEMS;

export default function HorizontalNav() {
  return (
    <nav aria-label="Primary navigation" className="bg-surface px-4 md:px-6">
      <ul className="flex min-w-0 flex-wrap items-center gap-1">
        {navigationItems.map((item) => (
          <li key={item.id} className="shrink-0">
            {item.enabled ? (
              <NavLink
                to={item.path}
                end={item.path === "/"}
                className={({ isActive }) =>
                  [
                    "inline-flex min-h-11 items-center whitespace-nowrap",
                    "border-b-2 px-3 text-label font-medium",
                    isActive
                      ? "border-primary bg-canvas text-primary font-semibold"
                      : "border-transparent text-ink hover:bg-canvas hover:text-primary",
                  ].join(" ")
                }
              >
                {item.label}
              </NavLink>
            ) : (
              <span
                role="link"
                aria-disabled="true"
                title={`${item.label} - Not yet available`}
                className="inline-flex min-h-11 cursor-not-allowed items-center whitespace-nowrap border-b-2 border-transparent px-3 text-label text-muted"
              >
                {item.label}
                <span className="sr-only">{" - Not yet available"}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
