"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Warm the client router cache for both mode URLs. Dynamic pages are not
 * cached by default in Next 15, so without this the first switch to a mode
 * pays a full server round trip even though the data is already in memory.
 */
export function PrefetchModes({ urls }: { urls: string[] }) {
  const router = useRouter();
  const key = urls.join("|");

  useEffect(() => {
    for (const url of key.split("|")) router.prefetch(url);
  }, [router, key]);

  return null;
}
