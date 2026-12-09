import { Skeleton } from "@/components/ui/skeleton";

export default function WorkspaceLoading() {
  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      <div className="border rounded-xl p-5 bg-card space-y-3">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-7 w-64 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 border rounded-xl bg-card divide-y">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="p-4 flex items-center justify-between gap-3">
              <div className="space-y-2 flex-1">
                <Skeleton className="h-4 w-48 max-w-full" />
                <Skeleton className="h-3 w-64 max-w-full" />
              </div>
              <Skeleton className="h-5 w-16 rounded" />
            </div>
          ))}
        </div>
        <div className="border rounded-xl p-4 bg-card space-y-3">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-20 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}
