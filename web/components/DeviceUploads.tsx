"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  clearDeviceUploads,
  readDeviceUploads,
  type DeviceUpload,
} from "@/lib/deviceUploads";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";

function daysBetween(start: string, end: string): number {
  return Math.max(
    1,
    Math.round(
      (new Date(end).getTime() - new Date(start).getTime()) / 86_400_000,
    ) + 1,
  );
}

export function DeviceUploads() {
  const [uploads, setUploads] = useState<DeviceUpload[] | null>(null);

  useEffect(() => {
    setUploads(readDeviceUploads());
  }, []);

  if (uploads === null) {
    return (
      <div className="card animate-pulse p-6">
        <div className="h-4 w-40 rounded bg-slate-200" />
        <div className="mt-3 h-3 w-72 max-w-full rounded bg-slate-100" />
      </div>
    );
  }

  if (uploads.length === 0) {
    return (
      <div className="card p-6 text-sm text-slate-600">
        <p className="font-medium text-slate-800">No uploads on this device yet</p>
        <p className="mt-1">
          Upload a CSV above. It will be stored in Postgres, and this browser will
          remember the dashboard link — other visitors will not see it.
        </p>
      </div>
    );
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">
            Uploads on this device
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Stored in this browser only. The dashboard data itself lives in Postgres.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500">
            {uploads.length} {uploads.length === 1 ? "dataset" : "datasets"}
          </span>
          <button
            type="button"
            className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
            onClick={() => {
              clearDeviceUploads();
              setUploads([]);
            }}
          >
            Clear list
          </button>
        </div>
      </div>

      <ul className="divide-y divide-slate-100">
        {uploads.map((upload) => (
          <li
            key={upload.id}
            className="flex flex-wrap items-center gap-3 px-5 py-3.5"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900">
                {upload.filename}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {formatDate(upload.rangeStart)} → {formatDate(upload.rangeEnd)} ·{" "}
                {daysBetween(upload.rangeStart, upload.rangeEnd)} days ·{" "}
                {formatNumber(upload.cleanRows)} checks · {upload.serviceCount}{" "}
                services · uploaded {formatDateTime(upload.uploadedAt)}
              </p>
            </div>
            <Link href={`/d/${upload.id}`} className="button-secondary shrink-0">
              Open dashboard
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
