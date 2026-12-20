
export function AlbumCardSkeleton({ index = 0 }: { index?: number }) {
  // Staggered diagonal feel via animation delay
  const delay = `${(index % 6) * 90}ms`;
  return (
    <div className="min-w-0">
      <div className="skeleton rounded-xl aspect-square w-full" style={{ animationDelay: delay }}>
        <div className="absolute inset-0" />
      </div>
      <div className="mt-3 space-y-2">
        <div className="skeleton h-3.5 w-3/4 rounded" style={{ animationDelay: delay }} />
        <div className="skeleton h-3 w-1/2 rounded" style={{ animationDelay: delay }} />
      </div>
    </div>
  );
}

export function TrackRowSkeleton({ index = 0 }: { index?: number }) {
  const delay = `${(index % 8) * 70}ms`;
  return (
    <div className="flex items-center gap-3 px-3 py-2">
      <div className="skeleton w-10 h-10 rounded-md" style={{ animationDelay: delay }} />
      <div className="flex-1 space-y-2">
        <div className="skeleton h-3 w-40 rounded" style={{ animationDelay: delay }} />
        <div className="skeleton h-2.5 w-24 rounded" style={{ animationDelay: delay }} />
      </div>
      <div className="skeleton h-2.5 w-10 rounded" style={{ animationDelay: delay }} />
    </div>
  );
}
