import { CheckCircle2, ShieldCheck } from "lucide-react";
import { DeviceUploads } from "@/components/DeviceUploads";
import { UploadForm } from "@/components/UploadForm";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const STEPS = [
  ["Upload", "The raw CSV is posted to a Lambda Function URL."],
  ["Clean", "It parses, validates, normalises and deduplicates."],
  ["Persist", "One transaction writes the check points to Neon."],
  ["Inspect", "The dashboard opens on the new dataset."],
];

const QUALITY_ITEMS = [
  "Duplicate agent reports",
  "Epoch, ISO and offset timestamps",
  "Seconds vs milliseconds",
  "Missing and negative latency",
  "Invalid status codes",
];

const COLUMNS =
  "service_id, service_name, timestamp, status_code, latency, latency_unit, agent, region";

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Upload a dataset</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Import a monitoring CSV. The serverless function validates and cleans it
            before it is stored.
          </p>
        </div>
        <Badge variant="outline" className="h-7 gap-1.5 px-2.5 font-normal">
          <ShieldCheck className="h-3.5 w-3.5" />
          free-tier pipeline · UTC
        </Badge>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <div id="upload" className="scroll-mt-20">
            <UploadForm />
          </div>

          <section>
            <div className="mb-3">
              <h2 className="text-lg font-semibold tracking-tight">Your uploads</h2>
              <p className="text-sm text-muted-foreground">
                Only this browser can see this list. The data itself is stored in
                Postgres and can be reopened later.
              </p>
            </div>
            <DeviceUploads />
          </section>
        </div>

        <aside className="min-w-0 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">What happens on upload</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {STEPS.map(([title, copy], index) => (
                <div key={title} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-muted text-[11px] font-medium text-muted-foreground">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-medium">{title}</p>
                    <p className="text-xs leading-5 text-muted-foreground">{copy}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Expected columns</CardTitle>
              <CardDescription className="text-xs">
                Extra columns are ignored.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-[11px] leading-5 text-muted-foreground">
                {COLUMNS}
              </pre>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                One row per check, normally every 15 minutes. Maximum 5 MB.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Handled for you</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {QUALITY_ITEMS.map((item) => (
                <div key={item} className="flex items-center gap-2 text-xs text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {item}
                </div>
              ))}
            </CardContent>
          </Card>
        </aside>
      </div>
    </main>
  );
}
