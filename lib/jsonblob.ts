const JSONBLOB_API = "https://jsonblob.com/api";

/** Public URL — works in browser, curl, and fetch (CORS-enabled). */
export function jsonblobShareUrl(id: string): string {
  return `https://api.jsonblob.com/api/v1/json/${id}`;
}

function jsonHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    "User-Agent": "monojson/1.0",
    ...extra,
  };
}

export function extractBlobId(res: Response): string | null {
  return (
    res.headers.get("x-jsonblob-id") ??
    res.headers.get("X-jsonblob-id") ??
    res.headers
      .get("location")
      ?.match(/\/api\/jsonBlob\/([^/]+)/)?.[1] ??
    res.headers.get("location")?.replace(/^\//, "") ??
    null
  );
}

export async function createBlob(body: unknown): Promise<{ id: string }> {
  const res = await fetch(`${JSONBLOB_API}/jsonBlob`, {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `jsonblob POST failed (${res.status})`);
  }

  const id = extractBlobId(res);
  if (!id) {
    throw new Error("jsonblob did not return a blob id.");
  }

  const check = await fetch(`${JSONBLOB_API}/jsonBlob/${id}`, {
    headers: { Accept: "application/json", "User-Agent": "monojson/1.0" },
    cache: "no-store",
  });
  if (!check.ok) {
    throw new Error("Blob was created but could not be retrieved.");
  }

  return { id };
}

export async function updateBlob(id: string, body: unknown): Promise<void> {
  const res = await fetch(`${JSONBLOB_API}/jsonBlob/${id}`, {
    method: "PUT",
    headers: jsonHeaders(),
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text();
    if (res.status === 404) {
      throw new Error("This blob no longer exists on jsonblob.com.");
    }
    throw new Error(text || `jsonblob PUT failed (${res.status})`);
  }
}

export async function fetchBlob(id: string): Promise<Response> {
  return fetch(`${JSONBLOB_API}/jsonBlob/${id}`, {
    headers: { Accept: "application/json", "User-Agent": "monojson/1.0" },
    cache: "no-store",
  });
}
