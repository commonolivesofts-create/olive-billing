import { Link } from "react-router";

export interface BreadcrumbItem {
  readonly label: string;
  readonly path?: string;
}

interface BreadcrumbProps {
  items: readonly BreadcrumbItem[];
}

export default function Breadcrumb({ items }: BreadcrumbProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <nav aria-label="Breadcrumb" className="mb-4">
      <ol className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-label">
        {items.map((item, index) => {
          const isCurrent = index === items.length - 1;

          return (
            <li
              key={`${index}-${item.label}`}
              className="flex min-w-0 items-center gap-2"
            >
              {index > 0 && (
                <span aria-hidden="true" className="text-ink">
                  /
                </span>
              )}

              {isCurrent ? (
                <span
                  aria-current="page"
                  className="break-words font-medium text-ink"
                >
                  {item.label}
                </span>
              ) : item.path ? (
                <Link
                  to={item.path}
                  className="break-words rounded-control text-primary hover:underline"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="break-words text-ink">{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
