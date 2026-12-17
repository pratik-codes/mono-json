const JSONSTORAGE_API = "https://jsonstorage.com";

export function jsonstorageShareUrl(id: string): string {
  return `${JSONSTORAGE_API}/${id}`;
}

function jsonHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    "User-Agent": "monojson/1.0",
    ...extra,
  };
}

async function readError(res: Response, fallback: string): Promise<string> {
  const text = await res.text();
  if (!text) return fallback;
  if (text.includes("<!DOCTYPE") || text.includes("<html")) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(text) as { error?: string; message?: string; detail?: string };
    return parsed.error || parsed.message || parsed.detail || text;
  } catch {
    return text.length > 200 ? fallback : text;
  }
}

export interface CreatedBlob {
  id: string;
  url: string;
  key: string;
}

export async function createBlob(body: unknown): Promise<CreatedBlob> {
  const res = await fetch(JSONSTORAGE_API, {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(
      await readError(res, `JSON storage POST failed (${res.status})`),
    );
  }

  const data = (await res.json()) as Partial<CreatedBlob>;
  if (!data.id || !data.url || !data.key) {
    throw new Error("JSON storage did not return an id, url, and key.");
  }

  return { id: data.id, url: data.url, key: data.key };
}

export async function updateBlob(
  id: string,
  body: unknown,
  key: string,
): Promise<void> {
  if (!key) {
    throw new Error(
      "Missing edit key. Re-host this JSON to create an updatable URL.",
    );
  }

  const res = await fetch(jsonstorageShareUrl(id), {
    method: "PUT",
    headers: jsonHeaders({ "X-Bin-Key": key }),
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!res.ok) {
    if (res.status === 404) {
      throw new Error("This blob no longer exists.");
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error("Edit key is invalid for this blob.");
    }
    throw new Error(
      await readError(res, `JSON storage PUT failed (${res.status})`),
    );
  }
}

export async function fetchBlob(id: string): Promise<Response> {
  return fetch(jsonstorageShareUrl(id), {
    headers: { Accept: "application/json", "User-Agent": "monojson/1.0" },
    cache: "no-store",
  });
}
