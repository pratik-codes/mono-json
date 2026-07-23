export interface ValidationResult {
  valid: boolean;
  empty?: boolean;
  error?: string;
  line?: number;
  col?: number;
  value?: unknown;
}

export interface DuplicateKey {
  key: string;
  line: number;
  col: number;
  firstLine: number;
  firstCol: number;
  path: string;
}

export function indexToLineCol(text: string, index: number) {
  if (index < 0) index = 0;
  if (index > text.length) index = text.length;
  let line = 1;
  let col = 1;
  for (let i = 0; i < index; i++) {
    if (text[i] === "\n") {
      line++;
      col = 1;
    } else {
      col++;
    }
  }
  return { line, col };
}

function extractPosition(message: string) {
  const posMatch = /position\s+(\d+)/i.exec(message);
  if (posMatch) return parseInt(posMatch[1], 10);
  const lineColMatch = /line\s+(\d+)\s+column\s+(\d+)/i.exec(message);
  if (lineColMatch) {
    return { line: +lineColMatch[1], col: +lineColMatch[2] };
  }
  return null;
}

export function validateJson(text: string): ValidationResult {
  if (!text || !text.trim()) {
    return { valid: false, empty: true, error: "Empty input" };
  }
  try {
    const value = JSON.parse(text);
    return { valid: true, value };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Invalid JSON";
    const pos = extractPosition(message);
    let line: number | undefined;
    let col: number | undefined;
    if (pos && typeof pos === "object") {
      line = pos.line;
      col = pos.col;
    } else if (typeof pos === "number") {
      const lc = indexToLineCol(text, pos);
      line = lc.line;
      col = lc.col;
    }
    return { valid: false, error: message, line, col };
  }
}

export function findDuplicateKeys(text: string): DuplicateKey[] {
  if (!text || !text.trim()) return [];
  const dupes: DuplicateKey[] = [];
  let i = 0;
  const len = text.length;
  const stack: { keys: Map<string, { line: number; col: number }>; path: string }[] = [];
  const pathStack: string[] = [];
  const lineColAt = (idx: number) => indexToLineCol(text, idx);

  const skipWs = () => {
    while (i < len) {
      const c = text[i];
      if (c === " " || c === "\t" || c === "\n" || c === "\r") i++;
      else break;
    }
  };

  const readString = () => {
    if (text[i] !== '"') return null;
    const startIdx = i;
    i++;
    let out = "";
    while (i < len) {
      const c = text[i];
      if (c === "\\") {
        const next = text[i + 1];
        if (next === undefined) return null;
        const escMap: Record<string, string> = {
          '"': '"',
          "\\": "\\",
          "/": "/",
          b: "\b",
          f: "\f",
          n: "\n",
          r: "\r",
          t: "\t",
        };
        if (escMap[next] !== undefined) {
          out += escMap[next];
          i += 2;
        } else if (next === "u") {
          const hex = text.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) return null;
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
        } else {
          return null;
        }
      } else if (c === '"') {
        i++;
        return { value: out, startIdx };
      } else {
        out += c;
        i++;
      }
    }
    return null;
  };

  while (i < len) {
    skipWs();
    if (i >= len) break;
    const c = text[i];
    if (c === "{") {
      stack.push({ keys: new Map(), path: pathStack.join(".") || "(root)" });
      i++;
      continue;
    }
    if (c === "}") {
      stack.pop();
      pathStack.pop();
      i++;
      continue;
    }
    if (c === "[") {
      pathStack.push("[]");
      i++;
      continue;
    }
    if (c === "]") {
      pathStack.pop();
      i++;
      continue;
    }
    if (c === ",") {
      if (pathStack.length && stack.length) pathStack.pop();
      i++;
      continue;
    }
    if (c === ":") {
      i++;
      continue;
    }
    if (c === '"') {
      const s = readString();
      if (!s) return dupes;
      let j = i;
      while (j < len && /\s/.test(text[j])) j++;
      if (text[j] === ":" && stack.length) {
        const frame = stack[stack.length - 1];
        const { line, col } = lineColAt(s.startIdx);
        if (frame.keys.has(s.value)) {
          const first = frame.keys.get(s.value)!;
          dupes.push({
            key: s.value,
            line,
            col,
            firstLine: first.line,
            firstCol: first.col,
            path: frame.path,
          });
        } else {
          frame.keys.set(s.value, { line, col });
        }
        pathStack.push(s.value);
      }
      continue;
    }
    i++;
  }
  return dupes;
}

export function prettyJson(text: string, indent = 2) {
  try {
    return JSON.stringify(JSON.parse(text), null, indent);
  } catch {
    return text;
  }
}

export function minifyJson(text: string) {
  try {
    return JSON.stringify(JSON.parse(text));
  } catch {
    return text;
  }
}

export interface JsonSummary {
  typeLabel: string;
  nodes: number;
  depth: number;
}

export function summarizeJson(value: unknown): JsonSummary {
  let nodes = 0;
  let depth = 0;

  const walk = (v: unknown, d: number) => {
    nodes++;
    depth = Math.max(depth, d);
    if (Array.isArray(v)) {
      for (const item of v) walk(item, d + 1);
    } else if (v !== null && typeof v === "object") {
      for (const item of Object.values(v)) walk(item, d + 1);
    }
  };

  walk(value, 1);

  let typeLabel: string;
  if (value === null) typeLabel = "null";
  else if (Array.isArray(value)) typeLabel = "array";
  else typeLabel = typeof value;

  return { typeLabel, nodes, depth };
}
