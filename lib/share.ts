import {
  compressToEncodedURIComponent,
  decompressFromEncodedURIComponent,
} from "lz-string";

export interface DiffShareState {
  l: string;
  r: string;
  v?: "split" | "unified";
}

export function encodeDiffShare(state: DiffShareState): string {
  return compressToEncodedURIComponent(JSON.stringify(state));
}

export function decodeDiffShare(encoded: string): DiffShareState | null {
  try {
    const json = decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    const parsed = JSON.parse(json) as Partial<DiffShareState>;
    if (typeof parsed.l !== "string" || typeof parsed.r !== "string") return null;
    return {
      l: parsed.l,
      r: parsed.r,
      v: parsed.v === "unified" ? "unified" : "split",
    };
  } catch {
    return null;
  }
}

export function buildDiffShareUrl(state: DiffShareState): string {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set("tab", "diff");
  url.searchParams.set("d", encodeDiffShare(state));
  return url.toString();
}
