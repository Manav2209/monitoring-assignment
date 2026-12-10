"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

export function StatsPanel({
  summary,
  children,
}: {
  summary: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const stored = window.localStorage.getItem("sla-stats-open");
    if (stored !== null) setOpen(stored === "true");
  }, []);

  function change(next: boolean) {
    setOpen(next);
    window.localStorage.setItem("sla-stats-open", String(next));
  }

  return (
    <Card className="overflow-hidden">
      <Collapsible open={open} onOpenChange={change}>
        <CollapsibleTrigger asChild>
          <Button
            variant="ghost"
            className="h-auto w-full justify-between rounded-none px-6 py-4 hover:bg-muted/50"
          >
            <div className="min-w-0 text-left">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tracking-tight">Overview</span>
                <Badge variant="secondary">filtered</Badge>
              </div>
              <div className="mt-1 truncate text-xs font-normal text-muted-foreground">
                {summary}
              </div>
            </div>
            <ChevronDown
              className={cn(
                "ml-4 h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                open && "rotate-180",
              )}
            />
          </Button>
        </CollapsibleTrigger>

        <CollapsibleContent>
          <div className="border-t">{children}</div>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
