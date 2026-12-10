"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { saveDeviceUpload } from "@/lib/deviceUploads";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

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
  const busy = state.kind === "uploading";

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

  function clearFile() {
    setFile(null);
    setState({ kind: "idle" });
    if (inputRef.current) inputRef.current.value = "";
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
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">Upload a monitoring CSV</CardTitle>
            <CardDescription>
              One row per check. The function cleans the file before it is stored.
            </CardDescription>
          </div>
          <Badge variant="secondary">CSV</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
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
          className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition ${
            dragging
              ? "border-primary bg-muted/60"
              : "border-border bg-muted/30 hover:border-muted-foreground/40"
          }`}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-background text-muted-foreground shadow-sm ring-1 ring-border">
            <Upload className="h-4 w-4" />
          </span>

          {file === null ? (
            <>
              <p className="mt-3 text-sm font-medium">Drop a CSV here</p>
              <p className="mt-1 text-xs text-muted-foreground">
                or choose a file — maximum 5 MB
              </p>
            </>
          ) : (
            <div className="mt-3 flex w-full max-w-md items-center gap-3 rounded-md border bg-background p-3 text-left shadow-sm">
              <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{file.name}</p>
                <p className="text-xs text-muted-foreground">
                  {(file.size / 1024).toFixed(1)} KB
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={clearFile}
                disabled={busy}
                aria-label="Remove file"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}

          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(event) => choose(event.target.files?.[0] ?? null)}
          />

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
            >
              Choose file
            </Button>
            <Button type="button" onClick={submit} disabled={file === null || busy}>
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Cleaning…
                </>
              ) : (
                "Upload & clean"
              )}
            </Button>
          </div>
        </div>

        {state.kind === "error" ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        ) : null}

        {state.kind === "success" ? (
          <Alert className="border-emerald-200 bg-emerald-50 text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            <AlertDescription className="text-emerald-800">
              Cleaned <strong>{state.filename}</strong>. Opening the dashboard…
            </AlertDescription>
          </Alert>
        ) : null}

        <p className="text-xs leading-5 text-muted-foreground">
          The raw CSV is sent directly to the deployed Lambda function. Only the
          dashboard link is remembered on this device.
        </p>
      </CardContent>
    </Card>
  );
}
