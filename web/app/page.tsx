import { DatasetList } from "@/components/DatasetList";
import { UploadForm } from "@/components/UploadForm";
import { getDatasets } from "@/lib/queries";
import type { Dataset } from "@/lib/types";

export const dynamic = "force-dynamic";

const QUALITY_ITEMS = [
  "Duplicate agent reports",
  "Epoch, ISO and offset timestamps",
  "Seconds vs milliseconds",
  "Missing and negative latency",
  "Invalid status codes",
];

export default async function HomePage() {
  let datasets: Dataset[] = [];
  let error: string | null = null;

  try {
    datasets = await getDatasets();
  } catch (caught) {
    error =
      caught instanceof Error
        ? caught.message
        : "Could not read the database.";
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.5 17.5 8 11l3.5 3.5L16 6.5l4.5 4.5"
              />
            </svg>
          </span>
          <div>
            <p className="text-sm font-semibold tracking-tight text-slate-900">SLA Lens</p>
            <p className="text-[11px] text-slate-500">health-check monitoring</p>
          </div>
        </div>
        <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-500">
          All times UTC
        </span>
      </header>

      <section className="mt-10 grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">
            SLA monitoring dashboard
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            Turn messy health-check logs into a defensible SLA view.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-slate-600">
            Upload a multi-agent CSV. A stateless Lambda function parses, validates
            and cleans it, stores the check points in Postgres, and hands back a
            dashboard with availability, incidents, latency and every data-quality
            decision that was made.
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {QUALITY_ITEMS.map((item) => (
              <div
                key={item}
                className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-600 shadow-sm"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.7-9.3a1 1 0 0 0-1.4-1.4L9 10.6 7.7 9.3a1 1 0 0 0-1.4 1.4l2 2a1 1 0 0 0 1.4 0l4-4Z"
                    clipRule="evenodd"
                  />
                </svg>
                {item}
              </div>
            ))}
          </div>
        </div>

        <UploadForm />
      </section>

      <section className="mt-10">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Recent uploads</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Every upload is isolated; the dashboard can be reopened at any time.
            </p>
          </div>
        </div>

        {error !== null ? (
          <div className="card border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
            <p className="font-semibold">The database is not reachable.</p>
            <p className="mt-1 text-amber-800">
              Set <code className="rounded bg-amber-100 px-1 py-0.5">DATABASE_URL</code>{" "}
              and apply <code className="rounded bg-amber-100 px-1 py-0.5">db/schema.sql</code>.
            </p>
            <p className="mt-2 break-all text-xs text-amber-700">{error}</p>
          </div>
        ) : (
          <DatasetList datasets={datasets} />
        )}
      </section>

      <section className="mt-10 grid gap-3 sm:grid-cols-4">
        {[
          ["1", "Upload", "Raw CSV from the browser"],
          ["2", "Clean", "Lambda: parse, validate, dedupe"],
          ["3", "Persist", "One transaction into Postgres"],
          ["4", "Inspect", "Stats above, filterable logs below"],
        ].map(([step, title, copy]) => (
          <div key={step} className="card p-4">
            <p className="text-[11px] font-semibold text-indigo-600">STEP {step}</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{title}</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">{copy}</p>
          </div>
        ))}
      </section>

      <footer className="mt-12 border-t border-slate-200 pt-5 text-xs text-slate-500">
        Next.js on Vercel · stateless AWS Lambda · Neon Postgres
      </footer>
    </main>
  );
}
