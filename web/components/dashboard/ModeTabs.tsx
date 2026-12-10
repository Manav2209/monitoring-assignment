"use client";

import Link from "next/link";
import { useLinkStatus } from "next/link";

function PendingDot() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-hidden="true"
      className="ml-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-current align-middle"
    />
  );
}

export function ModeTabs({
  mode,
  dayHref,
  rangeHref,
}: {
  mode: "day" | "range";
  dayHref: string;
  rangeHref: string;
}) {
  const active = "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white";
  const idle =
    "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50";

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <Link href={dayHref} prefetch={true} className={mode === "day" ? active : idle}>
        Single day
        <PendingDot />
      </Link>
      <Link href={rangeHref} prefetch={true} className={mode === "range" ? active : idle}>
        Date range
        <PendingDot />
      </Link>
    </div>
  );
}
