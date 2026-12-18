export type JsonPathChangeKind = "added" | "removed" | "changed";

export interface JsonPathChange {
  path: string;
  kind: JsonPathChangeKind;
}

export interface JsonDiffSummary {
  added: number;
  removed: number;
  changed: number;
  paths: JsonPathChange[];
}

const DEFAULT_PATH_CAP = 8;

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function joinPath(base: string, segment: string): string {
  if (!base) return segment;
  if (segment.startsWith("[")) return `${base}${segment}`;
  return `${base}.${segment}`;
}

function walk(
  a: unknown,
  b: unknown,
  path: string,
  out: JsonPathChange[],
): void {
  if (Object.is(a, b)) return;

  if (Array.isArray(a) && Array.isArray(b)) {
    const max = Math.max(a.length, b.length);
    for (let i = 0; i < max; i++) {
      const next = joinPath(path, `[${i}]`);
      if (i >= a.length) {
        out.push({ path: next || `[${i}]`, kind: "added" });
      } else if (i >= b.length) {
        out.push({ path: next || `[${i}]`, kind: "removed" });
      } else {
        walk(a[i], b[i], next, out);
      }
    }
    return;
  }

  if (isObject(a) && isObject(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      const next = joinPath(path, key);
      const hasA = Object.prototype.hasOwnProperty.call(a, key);
      const hasB = Object.prototype.hasOwnProperty.call(b, key);
      if (!hasA) {
        out.push({ path: next, kind: "added" });
      } else if (!hasB) {
        out.push({ path: next, kind: "removed" });
      } else {
        walk(a[key], b[key], next, out);
      }
    }
    return;
  }

  // Type mismatch or primitive change at this path.
  out.push({
    path: path || "(root)",
    kind: a === undefined ? "added" : b === undefined ? "removed" : "changed",
  });
}

export function summarizeJsonDiff(
  left: unknown,
  right: unknown,
  pathCap = DEFAULT_PATH_CAP,
): JsonDiffSummary {
  const all: JsonPathChange[] = [];
  walk(left, right, "", all);

  let added = 0;
  let removed = 0;
  let changed = 0;
  for (const c of all) {
    if (c.kind === "added") added++;
    else if (c.kind === "removed") removed++;
    else changed++;
  }

  return {
    added,
    removed,
    changed,
    paths: all.slice(0, pathCap),
  };
}
