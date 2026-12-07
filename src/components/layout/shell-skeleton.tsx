export function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh flex-1 animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="hidden w-20 border-r border-border bg-surface md:block lg:w-64" />
      <div className="flex-1 bg-canvas">
        <div className="h-16 border-b border-border bg-surface" />
        <div className="space-y-4 p-4 sm:p-6">
          <div className="h-8 w-48 rounded-lg bg-surface-muted" />
          <div className="h-32 rounded-2xl bg-surface-muted" />
        </div>
      </div>
    </div>
  );
}
