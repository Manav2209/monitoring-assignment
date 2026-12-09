import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  cleanCsv,
  normalizeLatency,
  normalizeStatus,
  parseCsv,
  parseTimestamp,
  validateServiceMap,
} from "../src/clean";
import { CsvValidationError, type RawCheck } from "../src/types";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const readFixture = (name: string) => readFileSync(join(fixtures, name), "utf8");

const csv = (rows: string[]) =>
  [
    "service_id,service_name,timestamp,status_code,latency,latency_unit,agent,region",
    ...rows,
  ].join("\n");

const DATASETS = [
  {
    file: "monitoring_checks_9d_seed101.csv",
    days: 9,
    raw: 4_672,
    clean: 4_320,
    duplicates: 352,
    invalid: 1,
    missingLatency: 48,
    negativeLatency: 1,
    epoch: 70,
    offset: 32,
    seconds: 924,
    failures: 41,
    availability: 99.051,
    maxLatency: 3_022,
    start: "2025-05-08T00:00:00.000Z",
    end: "2025-05-16T23:45:00.000Z",
  },
  {
    file: "monitoring_checks_12d_seed505.csv",
    days: 12,
    raw: 6_230,
    clean: 5_760,
    duplicates: 470,
    invalid: 1,
    missingLatency: 66,
    negativeLatency: 1,
    epoch: 93,
    offset: 43,
    seconds: 1_229,
    failures: 77,
    availability: 98.663,
    maxLatency: 2_452,
    start: "2025-04-10T00:00:00.000Z",
    end: "2025-04-21T23:45:00.000Z",
  },
  {
    file: "monitoring_checks_14d_seed202.csv",
    days: 14,
    raw: 7_269,
    clean: 6_720,
    duplicates: 549,
    // The lone 999 in this file shares a check point with a valid 200 from
    // agent-2, so the valid reading wins and no invalid row survives.
    invalid: 0,
    missingLatency: 72,
    negativeLatency: 1,
    epoch: 109,
    offset: 50,
    seconds: 1_435,
    failures: 105,
    availability: 98.438,
    maxLatency: 863,
    start: "2025-05-19T00:00:00.000Z",
    end: "2025-06-01T23:45:00.000Z",
  },
  {
    file: "monitoring_checks_21d_seed303.csv",
    days: 21,
    raw: 10_904,
    clean: 10_080,
    duplicates: 824,
    invalid: 1,
    missingLatency: 108,
    negativeLatency: 1,
    epoch: 163,
    offset: 76,
    seconds: 2_151,
    failures: 124,
    availability: 98.77,
    maxLatency: 1_696,
    start: "2025-04-03T00:00:00.000Z",
    end: "2025-04-23T23:45:00.000Z",
  },
  {
    file: "monitoring_checks_30d_seed404.csv",
    days: 30,
    raw: 15_577,
    clean: 14_400,
    duplicates: 1_177,
    invalid: 1,
    missingLatency: 167,
    negativeLatency: 1,
    epoch: 233,
    offset: 109,
    seconds: 3_095,
    failures: 182,
    availability: 98.736,
    maxLatency: 2_865,
    start: "2025-04-06T00:00:00.000Z",
    end: "2025-05-05T23:45:00.000Z",
  },
];

describe("cleanCsv on the provided datasets", () => {
  it.each(DATASETS)("$file matches the expected cleaning stats", (dataset) => {
    const result = cleanCsv(readFixture(dataset.file));

    expect(result.stats.rawRows).toBe(dataset.raw);
    expect(result.stats.cleanRows).toBe(dataset.clean);
    expect(result.stats.cleanRows).toBe(dataset.days * 96 * 5);
    expect(result.stats.duplicatesRemoved).toBe(dataset.duplicates);
    expect(result.stats.rawRows - result.stats.duplicatesRemoved).toBe(dataset.clean);
    expect(result.stats.rejectedRows).toBe(0);
    expect(result.stats.invalidRows).toBe(dataset.invalid);
    expect(result.stats.missingLatency).toBe(dataset.missingLatency);
    expect(result.stats.negativeLatency).toBe(dataset.negativeLatency);
    expect(result.stats.epochTimestamps).toBe(dataset.epoch);
    expect(result.stats.offsetTimestamps).toBe(dataset.offset);
    expect(result.stats.secondUnitRows).toBe(dataset.seconds);
    expect(result.stats.rangeStart?.toISOString()).toBe(dataset.start);
    expect(result.stats.rangeEnd?.toISOString()).toBe(dataset.end);
    expect(result.stats.services).toHaveLength(5);

    const valid = result.rows.filter((row) => row.isValid);
    const failures = valid.filter((row) => row.isFailure);
    expect(failures).toHaveLength(dataset.failures);
    expect(
      Number((((valid.length - failures.length) / valid.length) * 100).toFixed(3)),
    ).toBe(dataset.availability);
  });

  it.each(DATASETS)("$file has one check per service per 15-minute slot", (dataset) => {
    const result = cleanCsv(readFixture(dataset.file));

    const perServiceDay = new Map<string, number>();
    const seen = new Set<string>();

    for (const row of result.rows) {
      const day = row.checkedAt.toISOString().slice(0, 10);
      const serviceDay = `${row.serviceId}|${day}`;
      perServiceDay.set(serviceDay, (perServiceDay.get(serviceDay) ?? 0) + 1);

      const key = `${row.serviceId}|${row.checkedAt.toISOString()}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);

      expect(row.checkedAt.getUTCMinutes() % 15).toBe(0);
      expect(row.checkedAt.getUTCSeconds()).toBe(0);
      expect(row.checkedAt.getUTCMilliseconds()).toBe(0);
    }

    expect(perServiceDay.size).toBe(dataset.days * 5);
    for (const count of perServiceDay.values()) {
      expect(count).toBe(96);
    }
  });

  it.each(DATASETS)("$file has sane latency after unit normalisation", (dataset) => {
    const result = cleanCsv(readFixture(dataset.file));
    const latencies = result.rows
      .map((row) => row.latencyMs)
      .filter((value): value is number => value !== null);

    expect(latencies.length).toBeGreaterThan(0);
    expect(Math.min(...latencies)).toBe(76);
    expect(Math.max(...latencies)).toBe(dataset.maxLatency);
  });
});

describe("timestamp parsing", () => {
  it("normalises ISO Z, offset and epoch values to the same instant", () => {
    const expected = "2025-05-08T10:00:00.000Z";
    expect(parseTimestamp("2025-05-08T10:00:00Z")?.date.toISOString()).toBe(expected);
    expect(parseTimestamp("2025-05-08T15:30:00+05:30")?.date.toISOString()).toBe(expected);
    expect(parseTimestamp("1746698400")?.date.toISOString()).toBe(expected);
    expect(parseTimestamp("1746698400000")?.date.toISOString()).toBe(expected);
  });

  it("reports the original encoding", () => {
    expect(parseTimestamp("2025-05-08T10:00:00Z")?.kind).toBe("iso");
    expect(parseTimestamp("2025-05-08T15:30:00+05:30")?.kind).toBe("offset");
    expect(parseTimestamp("1746698400")?.kind).toBe("epoch");
  });

  it("treats a missing zone as UTC", () => {
    expect(parseTimestamp("2025-05-08T10:00:00")?.date.toISOString()).toBe(
      "2025-05-08T10:00:00.000Z",
    );
  });

  it("returns null for garbage", () => {
    expect(parseTimestamp("not-a-date")).toBeNull();
    expect(parseTimestamp("")).toBeNull();
  });
});

describe("dedupe", () => {
  it("collapses the same instant across Z, offset and epoch encodings", () => {
    const result = cleanCsv(
      csv([
        "svc-a,A,2025-05-08T10:00:00Z,200,100,ms,agent-1,ap-south-1",
        "svc-a,A,2025-05-08T15:30:00+05:30,200,0.12,s,agent-2,ap-south-1",
        "svc-a,A,1746698400,200,120,ms,agent-1,ap-south-1",
      ]),
    );

    expect(result.stats.cleanRows).toBe(1);
    expect(result.stats.duplicatesRemoved).toBe(2);
    expect(result.stats.epochTimestamps).toBe(1);
    expect(result.stats.offsetTimestamps).toBe(1);
    expect(result.stats.secondUnitRows).toBe(1);
    expect(result.rows[0]?.latencyMs).toBe(100);
  });

  it("prefers a valid status over an invalid one", () => {
    const result = cleanCsv(
      csv([
        "svc-a,A,2025-05-08T10:00:00Z,999,100,ms,agent-1,ap-south-1",
        "svc-a,A,2025-05-08T10:00:00Z,200,110,ms,agent-2,ap-south-1",
      ]),
    );

    expect(result.stats.cleanRows).toBe(1);
    expect(result.stats.invalidRows).toBe(0);
    expect(result.rows[0]?.statusCode).toBe(200);
    expect(result.rows[0]?.isFailure).toBe(false);
  });

  it("prefers a row with latency over one without", () => {
    const result = cleanCsv(
      csv([
        "svc-a,A,2025-05-08T10:00:00Z,200,,ms,agent-1,ap-south-1",
        "svc-a,A,2025-05-08T10:00:00Z,200,120,ms,agent-2,ap-south-1",
      ]),
    );

    expect(result.rows[0]?.latencyMs).toBe(120);
    expect(result.rows[0]?.agent).toBe("agent-2");
  });

  it("prefers agent-1 when both rows are otherwise equal", () => {
    const result = cleanCsv(
      csv([
        "svc-a,A,2025-05-08T10:00:00Z,200,110,ms,agent-2,ap-south-1",
        "svc-a,A,2025-05-08T10:00:00Z,200,100,ms,agent-1,ap-south-1",
      ]),
    );

    expect(result.rows[0]?.agent).toBe("agent-1");
    expect(result.rows[0]?.latencyMs).toBe(100);
  });
});

describe("latency normalisation", () => {
  it("converts seconds to milliseconds", () => {
    expect(normalizeLatency("0.717", "s").ms).toBe(717);
    expect(normalizeLatency("2", "sec").ms).toBe(2_000);
    expect(normalizeLatency("707", "ms").ms).toBe(707);
  });

  it("nulls and flags blanks, negatives and unknown units", () => {
    expect(normalizeLatency("", "ms")).toMatchObject({
      ms: null,
      flags: ["missing_latency"],
    });
    expect(normalizeLatency("-296", "ms")).toMatchObject({
      ms: null,
      flags: ["negative_latency"],
      negative: true,
    });
    expect(normalizeLatency("10", "fortnights")).toMatchObject({
      ms: null,
      flags: ["invalid_latency_unit"],
    });
    expect(normalizeLatency("abc", "ms")).toMatchObject({
      ms: null,
      flags: ["invalid_latency"],
    });
  });
});

describe("status normalisation", () => {
  it("classifies 2xx as success and everything else in range as failure", () => {
    expect(normalizeStatus("200")).toEqual({
      code: 200,
      isValid: true,
      isFailure: false,
      flags: [],
    });
    expect(normalizeStatus("301").isFailure).toBe(true);
    expect(normalizeStatus("500").isFailure).toBe(true);
    expect(normalizeStatus("503").isFailure).toBe(true);
  });

  it("marks out-of-range codes invalid rather than downtime", () => {
    expect(normalizeStatus("999")).toEqual({
      code: 999,
      isValid: false,
      isFailure: false,
      flags: ["invalid_status"],
    });
    expect(normalizeStatus("abc").isValid).toBe(false);
    expect(normalizeStatus("").isValid).toBe(false);
  });
});

describe("upload validation", () => {
  it("rejects a file missing required columns", () => {
    expect(() => parseCsv("service_id,status_code\nsvc-a,200")).toThrowError(
      CsvValidationError,
    );
    try {
      parseCsv("service_id,status_code\nsvc-a,200");
    } catch (error) {
      expect((error as CsvValidationError).code).toBe("MISSING_COLUMNS");
    }
  });

  it("rejects empty files", () => {
    expect(() => parseCsv("")).toThrowError(CsvValidationError);
  });

  it("rejects a file with only a header", () => {
    expect(() =>
      parseCsv(
        "service_id,service_name,timestamp,status_code,latency,latency_unit,agent,region",
      ),
    ).toThrowError(CsvValidationError);
  });

  it("rejects conflicting service names", () => {
    const rows: RawCheck[] = [
      {
        service_id: "svc-a",
        service_name: "A",
        timestamp: "2025-05-08T10:00:00Z",
        status_code: "200",
        latency: "100",
        latency_unit: "ms",
        agent: "agent-1",
        region: "ap-south-1",
      },
      {
        service_id: "svc-a",
        service_name: "B",
        timestamp: "2025-05-08T10:15:00Z",
        status_code: "200",
        latency: "100",
        latency_unit: "ms",
        agent: "agent-1",
        region: "ap-south-1",
      },
    ];

    expect(() => validateServiceMap(rows)).toThrowError(CsvValidationError);
  });

  it("drops rows with unusable timestamps instead of failing the upload", () => {
    const result = cleanCsv(
      csv([
        "svc-a,A,not-a-date,200,100,ms,agent-1,ap-south-1",
        "svc-a,A,2025-05-08T10:00:00Z,200,100,ms,agent-1,ap-south-1",
      ]),
    );

    expect(result.stats.rawRows).toBe(2);
    expect(result.stats.rejectedRows).toBe(1);
    expect(result.stats.cleanRows).toBe(1);
  });

  it("parses columns by name, not position", () => {
    const result = cleanCsv(
      [
        "region,agent,latency_unit,latency,status_code,timestamp,service_name,service_id",
        "ap-south-1,agent-1,ms,100,200,2025-05-08T10:00:00Z,A,svc-a",
      ].join("\n"),
    );

    expect(result.stats.cleanRows).toBe(1);
    expect(result.rows[0]?.serviceId).toBe("svc-a");
    expect(result.rows[0]?.latencyMs).toBe(100);
  });
});
