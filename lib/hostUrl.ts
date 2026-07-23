import { jsonblobShareUrl } from "@/lib/jsonblob";

export function parseHostedBlobId(value: string): string | null {
  const fromShare = value.match(/api\.jsonblob\.com\/api\/v1\/json\/([^/?#]+)/);
  if (fromShare?.[1]) return fromShare[1];
  const fromApp = value.match(/\/api\/host\/([^/?#]+)/);
  if (fromApp?.[1]) return fromApp[1];
  const fromJsonblob = value.match(/\/api\/jsonBlob\/([^/?#]+)/);
  if (fromJsonblob?.[1]) return fromJsonblob[1];
  const bare = value.match(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  );
  return bare?.[0] ?? null;
}

/** Public share URL (browser + curl + fetch). */
export function jsonblobUrl(id: string): string {
  return jsonblobShareUrl(id);
}

/** Local/deployed preview via this app's proxy. */
export function previewHostUrl(id: string, origin?: string): string {
  const base = origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  return `${base}/api/host/${id}`;
}

export function isLocalOrigin(origin?: string): boolean {
  const o = origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  try {
    const { hostname } = new URL(o);
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  } catch {
    return false;
  }
}

export function requestOrigin(request: Request): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  if (forwardedHost) {
    const proto = request.headers.get("x-forwarded-proto") ?? "https";
    return `${proto}://${forwardedHost}`;
  }
  return new URL(request.url).origin;
}
