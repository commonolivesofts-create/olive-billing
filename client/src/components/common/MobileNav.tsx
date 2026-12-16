import { useEffect, useId, useRef, useState } from "react";
import { NavLink } from "react-router";

import { NAVIGATION_ITEMS, type NavigationItem } from "../../app/navigation";

const navigationItems: readonly NavigationItem[] = NAVIGATION_ITEMS;

export default function MobileNav() {
  const [isOpen, setIsOpen] = useState(false);

  const navigationId = useId();

  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsideClick);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
    };
  }, [isOpen]);

  return (
    <div
      ref={containerRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === "Escape" && isOpen) {
          event.preventDefault();
          setIsOpen(false);
          buttonRef.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setIsOpen(false);
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={navigationId}
        className="inline-flex min-h-touch-target items-center justify-center gap-2 rounded-control border border-surface px-3 text-label font-medium text-surface hover:bg-primary focus-visible:outline-surface"
        onClick={() => setIsOpen((previous) => !previous)}
      >
        {isOpen ? "Close" : "Menu"}
      </button>

      <nav
        id={navigationId}
        aria-label="Mobile primary navigation"
        hidden={!isOpen}
        className="absolute top-full right-0 z-40 mt-2 w-56 max-w-[calc(100vw-2rem)] max-h-[70dvh] overflow-y-auto rounded-panel border border-border bg-surface p-2 text-ink shadow-dialog"
      >
        <ul className="space-y-1">
          {navigationItems.map((item) => (
            <li key={item.id}>
              {item.enabled ? (
                <NavLink
                  to={item.path}
                  end={item.path === "/"}
                  onClick={() => {
                    setIsOpen(false);
                    buttonRef.current?.focus();
                  }}
                  className={({ isActive }) =>
                    [
                      "flex min-h-touch-target items-center rounded-control px-3 text-label",
                      isActive
                        ? "bg-canvas font-semibold text-primary"
                        : "font-medium text-ink hover:bg-canvas hover:text-primary",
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
                  className="flex min-h-touch-target cursor-not-allowed items-center rounded-control px-3 text-label text-muted"
                >
                  {item.label}

                  <span className="sr-only">{" - Not yet available"}</span>
                </span>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
