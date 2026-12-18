import {
  compressToBase64,
  compressToEncodedURIComponent,
  decompressFromBase64,
  decompressFromEncodedURIComponent,
} from "lz-string";
import { minifyJson, validateJson } from "@/lib/jsonTools";

/** Conservative limit so proxies/CDNs don't reject the URL (URI_TOO_LONG). */
export const MAX_INLINE_SHARE_URL_LENGTH = 1800;

/** jsonstorage.com free-tier bin size limit. */
export const MAX_HOSTED_DIFF_BYTES = 100 * 1024;

export const DIFF_SHARE_MARKER = "diff" as const;

export interface DiffShareState {
  l: string;
  r: string;
  v?: "split" | "unified";
}

/** Legacy uncompressed hosted payload. */
export interface HostedDiffPayloadLegacy {
  _monojson: typeof DIFF_SHARE_MARKER;
  l: string;
  r: string;
  v?: "split" | "unified";
}

/** Compressed hosted payload (preferred — fits free-tier 100 KB bins). */
export interface HostedDiffPayloadCompressed {
  _monojson: typeof DIFF_SHARE_MARKER;
  z: string;
}

export type HostedDiffPayload =
  | HostedDiffPayloadLegacy
  | HostedDiffPayloadCompressed;

export function encodeDiffShare(state: DiffShareState): string {
  return compressToEncodedURIComponent(JSON.stringify(state));
}

export function decodeDiffShare(encoded: string): DiffShareState | null {
  try {
    const json = decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    return parseDiffShareFields(JSON.parse(json));
  } catch {
    return null;
  }
}

export function parseDiffShareFields(parsed: unknown): DiffShareState | null {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.l !== "string" || typeof obj.r !== "string") return null;
  return {
    l: obj.l,
    r: obj.r,
    v: obj.v === "unified" ? "unified" : "split",
  };
}

/** Shrink valid JSON sides before compress/upload. */
export function compactDiffShareState(state: DiffShareState): DiffShareState {
  const compactSide = (text: string) =>
    validateJson(text).valid ? minifyJson(text) : text;
  return {
    l: compactSide(state.l),
    r: compactSide(state.r),
    v: state.v === "unified" ? "unified" : "split",
  };
}

export function parseHostedDiffPayload(data: unknown): DiffShareState | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const obj = data as Record<string, unknown>;
  if (obj._monojson !== DIFF_SHARE_MARKER) return null;

  if (typeof obj.z === "string") {
    try {
      const json = decompressFromBase64(obj.z);
      if (!json) return null;
      return parseDiffShareFields(JSON.parse(json));
    } catch {
      return null;
    }
  }

  return parseDiffShareFields(obj);
}

export function toHostedDiffPayload(
  state: DiffShareState,
): HostedDiffPayloadCompressed {
  const compact = compactDiffShareState(state);
  return {
    _monojson: DIFF_SHARE_MARKER,
    z: compressToBase64(JSON.stringify(compact)),
  };
}

export function hostedDiffByteLength(payload: unknown): number {
  return new TextEncoder().encode(JSON.stringify(payload)).length;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  return `${(n / 1024).toFixed(1)} KB`;
}

/** Throws if the hosted payload would exceed the free-tier bin limit. */
export function assertHostedDiffFits(payload: unknown): void {
  const n = hostedDiffByteLength(payload);
  if (n > MAX_HOSTED_DIFF_BYTES) {
    throw new Error(
      `This diff is too large to share (${formatBytes(n)} after compression). Free hosting is limited to 100 KB — try a smaller JSON pair.`,
    );
  }
}

export function buildDiffShareUrl(state: DiffShareState): string {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set("tab", "diff");
  url.searchParams.set("d", encodeDiffShare(state));
  return url.toString();
}

export function buildHostedDiffShareUrl(id: string): string {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set("tab", "diff");
  url.searchParams.set("s", id);
  return url.toString();
}

export function isInlineShareTooLong(state: DiffShareState): boolean {
  return buildDiffShareUrl(state).length > MAX_INLINE_SHARE_URL_LENGTH;
}

export function friendlyShareError(message: string): string {
  if (/100\s*KB/i.test(message) || /too large/i.test(message)) {
    return message.includes("after compression")
      ? message
      : "This diff is too large for free hosting (100 KB limit). Try sharing a smaller JSON pair.";
  }
  return message;
}
