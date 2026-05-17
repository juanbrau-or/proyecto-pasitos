import { Skeleton } from "@/components/ui/skeleton";

export default function AnalyticsLoading() {
  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Skeleton className="h-8 w-72" />
          <Skeleton className="mt-3 h-4 w-[34rem] max-w-full" />
        </div>
        <Skeleton className="h-9 w-52" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Skeleton className="h-4 w-36" />
                <Skeleton className="mt-5 h-9 w-20" />
              </div>
              <Skeleton className="h-11 w-11" />
            </div>
            <Skeleton className="mt-5 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-2/3" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
          <Skeleton className="h-5 w-52" />
          <Skeleton className="mt-2 h-4 w-80 max-w-full" />
          <div className="mt-8 flex h-72 items-end gap-3">
            {[36, 80, 48, 120, 96, 160, 72, 200, 130, 180, 150, 220].map((height, index) => (
              <div key={`${height}-${index}`} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                <div className="flex h-56 w-full items-end">
                  <Skeleton className="w-full rounded-t-md" style={{ height }} />
                </div>
                <Skeleton className="h-3 w-8" />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="mt-2 h-4 w-full" />
          <div className="mt-6 space-y-6">
            {[0, 1, 2].map((item) => (
              <div key={item}>
                <div className="flex justify-between">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-4 w-10" />
                </div>
                <Skeleton className="mt-2 h-3 w-full rounded-full" />
                <Skeleton className="mt-2 h-3 w-56" />
              </div>
            ))}
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
      </div>
    </section>
  );
}
