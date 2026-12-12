import { SkeletonBlock } from '@/shared/ui/SkeletonBlock';

export function DashboardOverviewSkeleton() {
  return (
    <div
      role="status"
      aria-label="대시보드 불러오는 중"
      className="h-full overflow-auto bg-gray-950 p-4 sm:p-6"
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <SkeletonBlock className="h-9 w-40 rounded-lg" />
        <SkeletonBlock className="size-11 shrink-0 rounded-lg" />
      </div>
      <SkeletonBlock className="mb-4 h-36 w-full rounded-lg lg:h-24" />
      <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-4">
        {[0, 1, 2].map((key) => (
          <SkeletonBlock key={key} className="h-32 rounded-lg" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <SkeletonBlock className="h-80 rounded-lg" />
        <SkeletonBlock className="h-80 rounded-lg" />
      </div>
    </div>
  );
}
