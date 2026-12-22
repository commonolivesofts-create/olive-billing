interface SettingsFeedbackProps {
  successMessage?: string | null;
  errorMessage?: string | null;
  noticeMessage?: string | null;
}

export default function SettingsFeedback({
  successMessage,
  errorMessage,
  noticeMessage,
}: SettingsFeedbackProps) {
  if (!successMessage && !errorMessage && !noticeMessage) {
    return null;
  }

  return (
    <div className="space-y-3">
      {noticeMessage && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-control border border-border bg-canvas p-3 text-label text-ink"
        >
          {noticeMessage}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-control border border-primary/30 bg-primary/5 p-3 text-label text-primary"
        >
          {successMessage}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-control border border-error/30 bg-error/5 p-3 text-label text-error"
        >
          {errorMessage}
        </div>
      )}
    </div>
  );
}
