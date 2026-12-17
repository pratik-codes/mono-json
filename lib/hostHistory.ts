import { hostedUrl, parseHostedBlobId, previewHostUrl } from "@/lib/hostUrl";

export interface HostHistoryEntry {
  id: string;
  url: string;
  /** Edit key for updates — never shared in the public URL. */
  key?: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

const STORAGE_KEY = "mj-host-history";
const MAX_ENTRIES = 50;

function normalizeEntry(entry: HostHistoryEntry): HostHistoryEntry {
  const id = entry.id || parseHostedBlobId(entry.url) || entry.id;
  const isLegacyJsonblob =
    !entry.key &&
    (/jsonblob\.com/i.test(entry.url) ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      ));
  return {
    ...entry,
    id,
    // Keep legacy jsonblob URLs as-is (service is blocked); new hosts use jsonstorage.
    url: isLegacyJsonblob ? entry.url || hostedUrl(id) : hostedUrl(id),
    key: entry.key || undefined,
  };
}

export function loadHostHistory(): HostHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HostHistoryEntry[];
    if (!Array.isArray(parsed)) return [];
    const normalized = parsed.map(normalizeEntry);
    saveHostHistory(normalized);
    return normalized;
  } catch {
    return [];
  }
}

function saveHostHistory(entries: HostHistoryEntry[]) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(entries.slice(0, MAX_ENTRIES)),
  );
}

export function upsertHostHistory(
  entry: Omit<HostHistoryEntry, "createdAt" | "updatedAt"> & {
    createdAt?: number;
  },
) {
  const now = Date.now();
  const entries = loadHostHistory();
  const id = entry.id || parseHostedBlobId(entry.url) || entry.id;
  const existing = entries.find((e) => e.id === id);
  const record: HostHistoryEntry = normalizeEntry({
    id,
    url: entry.url,
    key: entry.key ?? existing?.key,
    content: entry.content,
    createdAt: entry.createdAt ?? existing?.createdAt ?? now,
    updatedAt: now,
  });
  const idx = entries.findIndex((e) => e.id === id);
  if (idx >= 0) {
    entries[idx] = record;
  } else {
    entries.unshift(record);
  }
  entries.sort((a, b) => b.updatedAt - a.updatedAt);
  saveHostHistory(entries);
  return record;
}

export function removeHostHistory(id: string) {
  saveHostHistory(loadHostHistory().filter((e) => e.id !== id));
}

export function entryPreviewUrl(entry: HostHistoryEntry): string {
  return previewHostUrl(entry.id);
}
