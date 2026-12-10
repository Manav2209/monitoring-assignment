import { NextResponse, type NextRequest } from "next/server";
import { LOG_PAGE_SIZE, MAX_PAGE } from "@/lib/constants";
import { getChecksPage } from "@/lib/queries";
import type { ResultFilter } from "@/lib/types";

export const dynamic = "force-dynamic";

const RESULT_FILTERS: ResultFilter[] = ["all", "success", "failure", "invalid"];

/**
 * Read-only endpoint used by the dashboard's client-side log pagination.
 * It keeps page changes from re-rendering the whole server page (and stats).
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const datasetId = searchParams.get("datasetId");
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  if (datasetId === null || from === null || to === null) {
    return NextResponse.json(
      { error: "datasetId, from and to are required" },
      { status: 400 },
    );
  }

  const fromDate = new Date(from);
  const toDate = new Date(to);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
    return NextResponse.json({ error: "Invalid date range" }, { status: 400 });
  }

  const requestedResult = (searchParams.get("result") ?? "all") as ResultFilter;
  const result = RESULT_FILTERS.includes(requestedResult)
    ? requestedResult
    : "all";

  const requestedPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Math.min(
    Math.max(1, Number.isFinite(requestedPage) ? requestedPage : 1),
    MAX_PAGE,
  );

  try {
    const data = await getChecksPage(
      {
        datasetId,
        from: fromDate,
        to: toDate,
        serviceId: searchParams.get("service") || null,
      },
      { result, agent: searchParams.get("agent") || null },
      page,
      LOG_PAGE_SIZE,
    );

    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (caught) {
    console.error("GET /api/checks failed", caught);
    return NextResponse.json(
      { error: "Could not load checks" },
      { status: 500 },
    );
  }
}
