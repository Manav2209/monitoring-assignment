import Link from "next/link";
import { Activity, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Activity className="h-4 w-4" />
          </span>
          <span className="text-sm font-semibold tracking-tight">SLA Lens</span>
          <Badge variant="secondary" className="ml-1 hidden sm:inline-flex">
            monitoring
          </Badge>
        </Link>

        <nav className="flex items-center gap-1">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/">Uploads</Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/#upload">
              <Upload className="h-4 w-4" />
              Upload
            </Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}
