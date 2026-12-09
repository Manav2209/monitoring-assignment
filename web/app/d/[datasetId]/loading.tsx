export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
      <div className="h-3 w-20 animate-pulse rounded bg-slate-200" />
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="h-7 w-80 max-w-full animate-pulse rounded bg-slate-200" />
          <div className="mt-2 h-4 w-96 max-w-full animate-pulse rounded bg-slate-100" />
        </div>
        <div className="flex gap-2">
          <div className="h-6 w-16 animate-pulse rounded-full bg-slate-100" />
          <div className="h-6 w-32 animate-pulse rounded-full bg-slate-100" />
        </div>
      </div>

      <div className="mt-6 animate-pulse rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <div className="h-4 w-24 rounded bg-slate-200" />
          <div className="h-4 w-16 rounded bg-slate-100" />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-28 rounded-xl bg-slate-100" />
          ))}
        </div>
        <div className="mt-4 h-56 rounded-xl bg-slate-100" />
      </div>

      <div className="mt-6 h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
    </main>
  );
}
