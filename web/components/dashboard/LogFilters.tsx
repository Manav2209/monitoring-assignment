"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition, type FormEvent } from "react";
import type { ParsedDashboardFilters } from "@/lib/filters";
import type { ServiceRef } from "@/lib/types";

export function LogFilters({
  base,
  filters,
  services,
  agents,
}: {
  base: string;
  filters: ParsedDashboardFilters;
  services: ServiceRef[];
  agents: string[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    params.set("mode", filters.mode);

    for (const key of ["date", "from", "to", "service", "result", "agent"]) {
      const value = formData.get(key);
      if (typeof value === "string" && value.trim() !== "" && value !== "all") {
        params.set(key, value);
      }
    }

    // Reset to page 1 on any filter change; the server clamps out-of-range pages.
    startTransition(() => {
      router.push(`${base}?${params.toString()}`);
    });
  }

  return (
    <form
      method="get"
      action={base}
      onSubmit={submit}
      aria-busy={isPending}
      className="mt-3 grid gap-3 md:grid-cols-6"
    >
      <input type="hidden" name="mode" value={filters.mode} />

      {filters.mode === "day" ? (
        <label className="md:col-span-2">
          <span className="label">Day (UTC)</span>
          <input
            type="date"
            name="date"
            defaultValue={filters.date ?? ""}
            className="input"
          />
        </label>
      ) : (
        <>
          <label className="md:col-span-1">
            <span className="label">From (UTC)</span>
            <input
              type="date"
              name="from"
              defaultValue={filters.from ?? ""}
              className="input"
            />
          </label>
          <label className="md:col-span-1">
            <span className="label">To (UTC)</span>
            <input
              type="date"
              name="to"
              defaultValue={filters.to ?? ""}
              className="input"
            />
          </label>
        </>
      )}

      <label>
        <span className="label">Service</span>
        <select name="service" defaultValue={filters.service ?? ""} className="input">
          <option value="">All services</option>
          {services.map((service) => (
            <option key={service.serviceId} value={service.serviceId}>
              {service.serviceName}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span className="label">Result</span>
        <select name="result" defaultValue={filters.result} className="input">
          <option value="all">All readings</option>
          <option value="success">Successful</option>
          <option value="failure">Failed</option>
          <option value="invalid">Invalid</option>
        </select>
      </label>

      <label>
        <span className="label">Agent</span>
        <select name="agent" defaultValue={filters.agent ?? ""} className="input">
          <option value="">All agents</option>
          {agents.map((agent) => (
            <option key={agent} value={agent}>
              {agent}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-end gap-2">
        <button
          type="submit"
          className="button-primary w-full"
          disabled={isPending}
        >
          {isPending ? "Loading…" : "Apply"}
        </button>
        <Link href={base} className="button-secondary" aria-disabled={isPending}>
          Reset
        </Link>
      </div>
    </form>
  );
}
