import { Skeleton } from "@/components/ui/skeleton";

export default function FilesLoading() {
  return (
    <section className="space-y-6">
      <div>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="mt-3 h-4 w-[32rem] max-w-full" />
      </div>
      <div className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-28 w-full lg:col-span-2" />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="rounded-lg border border-stone-200 bg-white p-4 shadow-sm">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="mb-3 h-16 w-full" />
          ))}
        </div>
        <div className="rounded-lg border border-stone-200 bg-white p-4 shadow-sm">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="mb-3 h-12 w-full" />
          ))}
        </div>
      </div>
    </section>
  );
}
