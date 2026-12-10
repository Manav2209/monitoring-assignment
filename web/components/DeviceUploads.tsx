"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, FileText } from "lucide-react";
import {
  clearDeviceUploads,
  readDeviceUploads,
  type DeviceUpload,
} from "@/lib/deviceUploads";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function daysBetween(start: string, end: string): number {
  return Math.max(
    1,
    Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86_400_000) +
      1,
  );
}

export function DeviceUploads() {
  const [uploads, setUploads] = useState<DeviceUpload[] | null>(null);

  useEffect(() => {
    setUploads(readDeviceUploads());
  }, []);

  if (uploads === null) {
    return (
      <Card>
        <CardContent className="space-y-3 pt-6">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (uploads.length === 0) {
    return (
      <Card>
        <CardContent className="flex items-start gap-3 pt-6 text-sm text-muted-foreground">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
            <FileText className="h-4 w-4" />
          </span>
          <div>
            <p className="font-medium text-foreground">No uploads on this device</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Upload a CSV above. This browser will remember the dashboard link;
              other visitors will not see it.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
        <div>
          <CardTitle className="text-base">Uploaded datasets</CardTitle>
          <CardDescription>
            Stored in this browser only. The data lives in Postgres.
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{uploads.length}</Badge>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              clearDeviceUploads();
              setUploads([]);
            }}
          >
            Clear
          </Button>
        </div>
      </CardHeader>
      <CardContent className="px-0 pb-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Dataset</TableHead>
              <TableHead>Range</TableHead>
              <TableHead className="text-right">Checks</TableHead>
              <TableHead className="text-right">Services</TableHead>
              <TableHead>Uploaded</TableHead>
              <TableHead className="pr-6 text-right"> </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {uploads.map((upload, index) => (
              <TableRow key={upload.id}>
                <TableCell className="pl-6">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{upload.filename}</span>
                    {index === 0 ? <Badge variant="secondary">latest</Badge> : null}
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                  {formatDate(upload.rangeStart)} → {formatDate(upload.rangeEnd)}
                  <span className="ml-1 text-xs">
                    ({daysBetween(upload.rangeStart, upload.rangeEnd)}d)
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(upload.cleanRows)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {upload.serviceCount}
                </TableCell>
                <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                  {formatDateTime(upload.uploadedAt)}
                </TableCell>
                <TableCell className="pr-6 text-right">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/d/${upload.id}`}>
                      Open
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
