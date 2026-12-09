export interface DeviceUpload {
  id: string;
  filename: string;
  uploadedAt: string;
  rangeStart: string;
  rangeEnd: string;
  cleanRows: number;
  serviceCount: number;
}

const STORAGE_KEY = "sla-lens-uploads-v1";
const MAX_ENTRIES = 20;

/**
 * The upload history is deliberately device-local. The server does not know
 * who uploaded what (there is no auth or tenancy in this exercise), so the
 * landing page remembers only the datasets uploaded from this browser.
 */
export function readDeviceUploads(): DeviceUpload[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(isDeviceUpload)
      .sort(
        (left, right) =>
          new Date(right.uploadedAt).getTime() -
          new Date(left.uploadedAt).getTime(),
      )
      .slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

export function saveDeviceUpload(upload: DeviceUpload): DeviceUpload[] {
  const existing = readDeviceUploads().filter((entry) => entry.id !== upload.id);
  const next = [upload, ...existing].slice(0, MAX_ENTRIES);

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private browsing / storage disabled: the dashboard URL still works.
  }

  return next;
}

export function clearDeviceUploads(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

function isDeviceUpload(value: unknown): value is DeviceUpload {
  if (value === null || typeof value !== "object") return false;
  const candidate = value as Partial<DeviceUpload>;

  return (
    typeof candidate.id === "string" &&
    typeof candidate.filename === "string" &&
    typeof candidate.uploadedAt === "string" &&
    typeof candidate.rangeStart === "string" &&
    typeof candidate.rangeEnd === "string" &&
    typeof candidate.cleanRows === "number" &&
    typeof candidate.serviceCount === "number"
  );
}
