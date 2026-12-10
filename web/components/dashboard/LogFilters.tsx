"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { RotateCcw } from "lucide-react";
import type { ParsedDashboardFilters } from "@/lib/filters";
import type { ServiceRef } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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
  const [service, setService] = useState(filters.service ?? "all");
  const [result, setResult] = useState(filters.result);
  const [agent, setAgent] = useState(filters.agent ?? "all");
  const [date, setDate] = useState(filters.date ?? "");
  const [from, setFrom] = useState(filters.from ?? "");
  const [to, setTo] = useState(filters.to ?? "");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const params = new URLSearchParams();
    params.set("mode", filters.mode);

    if (filters.mode === "day") {
      if (date) params.set("date", date);
    } else {
      if (from) params.set("from", from);
      if (to) params.set("to", to);
    }

    if (service !== "all") params.set("service", service);
    if (result !== "all") params.set("result", result);
    if (agent !== "all") params.set("agent", agent);

    startTransition(() => {
      router.push(`${base}?${params.toString()}`);
    });
  }

  return (
    <form
      onSubmit={submit}
      aria-busy={isPending}
      className="grid gap-3 rounded-lg border bg-muted/30 p-4 md:grid-cols-2 lg:grid-cols-6"
    >
      {filters.mode === "day" ? (
        <div className="lg:col-span-2">
          <Label htmlFor="filter-date" className="mb-1.5 block text-xs text-muted-foreground">
            Day (UTC)
          </Label>
          <Input
            id="filter-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>
      ) : (
        <>
          <div>
            <Label htmlFor="filter-from" className="mb-1.5 block text-xs text-muted-foreground">
              From (UTC)
            </Label>
            <Input
              id="filter-from"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="filter-to" className="mb-1.5 block text-xs text-muted-foreground">
              To (UTC)
            </Label>
            <Input
              id="filter-to"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>
        </>
      )}

      <div>
        <Label className="mb-1.5 block text-xs text-muted-foreground">Service</Label>
        <Select value={service} onValueChange={setService}>
          <SelectTrigger>
            <SelectValue placeholder="All services" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All services</SelectItem>
            {services.map((entry) => (
              <SelectItem key={entry.serviceId} value={entry.serviceId}>
                {entry.serviceName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label className="mb-1.5 block text-xs text-muted-foreground">Result</Label>
        <Select value={result} onValueChange={(value) => setResult(value as typeof result)}>
          <SelectTrigger>
            <SelectValue placeholder="All readings" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All readings</SelectItem>
            <SelectItem value="success">Successful</SelectItem>
            <SelectItem value="failure">Failed</SelectItem>
            <SelectItem value="invalid">Invalid</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label className="mb-1.5 block text-xs text-muted-foreground">Agent</Label>
        <Select value={agent} onValueChange={setAgent}>
          <SelectTrigger>
            <SelectValue placeholder="All agents" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All agents</SelectItem>
            {agents.map((entry) => (
              <SelectItem key={entry} value={entry}>
                {entry}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-end gap-2">
        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending ? "Loading…" : "Apply"}
        </Button>
        <Button type="button" variant="outline" size="icon" asChild>
          <Link href={base} aria-label="Reset filters">
            <RotateCcw className="h-4 w-4" />
          </Link>
        </Button>
      </div>
    </form>
  );
}
