"use client";

import Link from "next/link";
import { useLinkStatus } from "next/link";
import { cn } from "@/lib/utils";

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
  return (
    <div className="inline-flex items-center rounded-lg bg-muted p-1">
      <Link
        href={dayHref}
        prefetch={true}
        className={cn(
          "rounded-md px-3 py-1 text-sm font-medium transition-colors",
          mode === "day"
            ? "bg-background text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        Single day
        <PendingDot />
      </Link>
      <Link
        href={rangeHref}
        prefetch={true}
        className={cn(
          "rounded-md px-3 py-1 text-sm font-medium transition-colors",
          mode === "range"
            ? "bg-background text-foreground shadow-sm"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        Date range
        <PendingDot />
      </Link>
    </div>
  );
}
