"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { saveDeviceUpload } from "@/lib/deviceUploads";

type UploadState =
  | { kind: "idle" }
  | { kind: "uploading" }
  | { kind: "error"; message: string }
  | { kind: "success"; datasetId: string; filename: string };

const MAX_BYTES = 5 * 1024 * 1024;

export function UploadForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [state, setState] = useState<UploadState>({ kind: "idle" });

  const uploadUrl = process.env.NEXT_PUBLIC_UPLOAD_URL;
  const disabled = state.kind === "uploading";

  function choose(nextFile: File | null) {
    if (nextFile === null) return;

    if (!nextFile.name.toLowerCase().endsWith(".csv")) {
      setState({ kind: "error", message: "Choose a .csv file." });
      return;
    }
    if (nextFile.size > MAX_BYTES) {
      setState({
        kind: "error",
        message: `That file is ${(nextFile.size / 1024 / 1024).toFixed(1)} MB. The limit is 5 MB.`,
      });
      return;
    }

    setFile(nextFile);
    setState({ kind: "idle" });
  }

  async function submit() {
    if (file === null) return;
    if (!uploadUrl) {
      setState({
        kind: "error",
        message:
          "NEXT_PUBLIC_UPLOAD_URL is not configured. Deploy the Lambda function and set the environment variable.",
      });
      return;
    }

    setState({ kind: "uploading" });

    try {
      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          "Content-Type": "text/csv",
          "X-Filename": file.name,
        },
        body: file,
      });

      const payload = (await response.json().catch(() => null)) as
        | {
            dataset?: {
              id: string;
              filename: string;
              uploadedAt: string;
              rangeStart: string;
              rangeEnd: string;
              cleanRows: number;
              services?: { serviceId: string; serviceName: string }[];
            };
            error?: { message?: string };
          }
        | null;

      if (!response.ok) {
        setState({
          kind: "error",
          message:
            payload?.error?.message ?? `Upload failed (HTTP ${response.status}).`,
        });
        return;
      }

      if (payload?.dataset === undefined) {
        setState({ kind: "error", message: "Upload succeeded but returned no dataset." });
        return;
      }

      saveDeviceUpload({
        id: payload.dataset.id,
        filename: payload.dataset.filename,
        uploadedAt: payload.dataset.uploadedAt ?? new Date().toISOString(),
        rangeStart: payload.dataset.rangeStart ?? "",
        rangeEnd: payload.dataset.rangeEnd ?? "",
        cleanRows: payload.dataset.cleanRows ?? 0,
        serviceCount: payload.dataset.services?.length ?? 0,
      });

      setState({
        kind: "success",
        datasetId: payload.dataset.id,
        filename: payload.dataset.filename,
      });

      router.refresh();
      router.push(`/d/${payload.dataset.id}`);
    } catch (caught) {
      setState({
        kind: "error",
        message:
          caught instanceof Error
            ? `Could not reach the upload function: ${caught.message}`
            : "Could not reach the upload function.",
      });
    }
  }

  return (
    <div className="card p-5 sm:p-6">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          choose(event.dataTransfer.files?.[0] ?? null);
        }}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${
          dragging
            ? "border-indigo-400 bg-indigo-50"
            : "border-slate-300 bg-slate-50/60"
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-9 w-9 text-slate-400"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 16.5v1.25A2.25 2.25 0 0 0 6.25 20h11.5A2.25 2.25 0 0 0 20 17.75V16.5"
          />
        </svg>

        <p className="mt-3 text-sm font-medium text-slate-700">
          {file === null ? "Drop a monitoring CSV here" : file.name}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {file === null
            ? "or choose a file — up to 5 MB"
            : `${(file.size / 1024).toFixed(1)} KB selected`}
        </p>

        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(event) => choose(event.target.files?.[0] ?? null)}
        />

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            className="button-secondary"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
          >
            Choose file
          </button>
          <button
            type="button"
            className="button-primary"
            onClick={submit}
            disabled={file === null || disabled}
          >
            {state.kind === "uploading" ? "Cleaning…" : "Upload & clean"}
          </button>
        </div>
      </div>

      {state.kind === "error" ? (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
        >
          {state.message}
        </p>
      ) : null}

      {state.kind === "success" ? (
        <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Cleaned <strong>{state.filename}</strong>. Opening the dashboard…
        </p>
      ) : null}

      <p className="mt-3 text-xs text-slate-500">
        The raw CSV is sent to the deployed Lambda function, cleaned, and stored in
        Postgres. Nothing is written to disk here.
      </p>
    </div>
  );
}
