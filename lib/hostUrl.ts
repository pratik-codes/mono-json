import { jsonstorageShareUrl } from "@/lib/jsonstorage";

export function parseHostedBlobId(value: string): string | null {
  const fromStorage = value.match(/jsonstorage\.com\/([^/?#]+)/);
  if (fromStorage?.[1]) return fromStorage[1];
  const fromApp = value.match(/\/api\/host\/([^/?#]+)/);
  if (fromApp?.[1]) return fromApp[1];
  // Legacy jsonblob share / API URLs
  const fromJsonblobV1 = value.match(
    /api\.jsonblob\.com\/api\/v1\/json\/([^/?#]+)/,
  );
  if (fromJsonblobV1?.[1]) return fromJsonblobV1[1];
  const fromJsonblob = value.match(/\/api\/jsonBlob\/([^/?#]+)/);
  if (fromJsonblob?.[1]) return fromJsonblob[1];
  const bareUuid = value.match(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  );
  if (bareUuid?.[0]) return bareUuid[0];
  const bareId = value.match(/^[A-Za-z0-9_-]{8,64}$/);
  return bareId?.[0] ?? null;
}

/** Public share URL (browser + curl + fetch). */
export function hostedUrl(id: string): string {
  return jsonstorageShareUrl(id);
}

/** @deprecated Use hostedUrl */
export function jsonblobUrl(id: string): string {
  return hostedUrl(id);
}

/** Local/deployed preview via this app's proxy. */
export function previewHostUrl(id: string, origin?: string): string {
  const base =
    origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  return `${base}/api/host/${id}`;
}

export function isLocalOrigin(origin?: string): boolean {
  const o =
    origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  try {
    const { hostname } = new URL(o);
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "[::1]"
    );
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
