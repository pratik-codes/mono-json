import { jsonblobUrl, parseHostedBlobId, previewHostUrl } from "@/lib/hostUrl";

export interface HostHistoryEntry {
  id: string;
  url: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

const STORAGE_KEY = "mj-host-history";
const MAX_ENTRIES = 50;

function normalizeEntry(entry: HostHistoryEntry): HostHistoryEntry {
  const id = entry.id || parseHostedBlobId(entry.url) || entry.id;
  return {
    ...entry,
    id,
    url: jsonblobUrl(id),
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
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
}

export function upsertHostHistory(
  entry: Omit<HostHistoryEntry, "createdAt" | "updatedAt"> & { createdAt?: number },
) {
  const now = Date.now();
  const entries = loadHostHistory();
  const id = entry.id || parseHostedBlobId(entry.url) || entry.id;
  const record: HostHistoryEntry = normalizeEntry({
    id,
    url: entry.url,
    content: entry.content,
    createdAt: entry.createdAt ?? entries.find((e) => e.id === id)?.createdAt ?? now,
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
