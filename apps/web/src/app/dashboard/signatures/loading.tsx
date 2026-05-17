import { Skeleton } from "@/components/ui/skeleton";

export default function SignaturesLoading() {
  return (
    <section className="space-y-6">
      <div>
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-3 h-4 w-[34rem] max-w-full" />
      </div>
      {[0, 1, 2].map((item) => (
        <div key={item} className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
          <Skeleton className="h-6 w-80 max-w-full" />
          <Skeleton className="mt-4 h-20 w-full" />
          <Skeleton className="mt-4 h-10 w-40" />
        </div>
      ))}
    </section>
  );
}
