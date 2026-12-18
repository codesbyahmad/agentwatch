export function Skeleton({ className = "", style }) {
  return <div className={`aw-skeleton ${className}`} style={style} aria-hidden="true" />;
}

export function KpiSkeleton() {
  return (
    <div className="aw-card p-5">
      <div className="flex items-center justify-between">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-9 w-9 rounded-xl" />
      </div>
      <Skeleton className="mt-5 h-8 w-20" />
      <Skeleton className="mt-2.5 h-3 w-32" />
    </div>
  );
}

export function ListSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="aw-card-soft flex items-center gap-4 p-4">
          <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <div className="flex h-[260px] items-end gap-3 px-2 pb-2">
      {[42, 68, 35, 82, 55, 74, 48, 90, 60, 38, 72, 52].map((height, index) => (
        <Skeleton key={index} className="flex-1" style={{ height: `${height}%` }} />
      ))}
    </div>
  );
}
