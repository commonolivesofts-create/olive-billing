import type { ReactNode } from "react";

import LoadingState from "./LoadingState";
import EmptyState from "./EmptyState";
import ErrorState from "./ErrorState";

type AsyncStatus = "loading" | "error" | "empty" | "success";

interface AsyncStateProps {
  status: AsyncStatus;
  children: ReactNode;
  loadingContent?: ReactNode;
  loadingTitle?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyVariant?: "records" | "search";
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  errorTitle?: string;
  errorDescription?: string;
  onRetry?: () => void;
  retrying?: boolean;
  refreshing?: boolean;
  className?: string;
}

export default function AsyncState({
  status,
  children,
  loadingContent,
  loadingTitle,
  emptyTitle,
  emptyDescription,
  emptyVariant = "records",
  emptyActionLabel,
  onEmptyAction,
  errorTitle,
  errorDescription,
  onRetry,
  retrying = false,
  refreshing = false,
  className = "",
}: AsyncStateProps) {
  let content: ReactNode;

  switch (status) {
    case "loading":
      content = loadingContent ?? <LoadingState title={loadingTitle} />;
      break;

    case "error":
      content = (
        <ErrorState
          title={errorTitle}
          description={errorDescription}
          onRetry={onRetry}
          retrying={retrying}
        />
      );
      break;

    case "empty":
      content = (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          variant={emptyVariant}
          actionLabel={emptyActionLabel}
          onAction={onEmptyAction}
        />
      );
      break;

    case "success":
      content = (
        <>
          {refreshing && (
            <LoadingState title="Refreshing..." variant="inline" />
          )}

          {children}
        </>
      );
      break;
  }

  return (
    <div className={["min-w-0", className].filter(Boolean).join(" ")}>
      {content}
    </div>
  );
}
