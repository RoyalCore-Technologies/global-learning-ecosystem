export default function RootLoading() {
  return (
    <div
      className="min-h-screen flex items-center justify-center bg-surface-secondary px-4"
      role="status"
      aria-live="polite"
      aria-label="Loading Learnova"
    >
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
        <p className="text-sm font-medium text-muted-foreground">Loading…</p>
      </div>
    </div>
  );
}
