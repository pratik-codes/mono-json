"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import { diffLines, type Change } from "diff";
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  Columns2,
  Eraser,
  Filter,
  Link2,
  Loader2,
  Rows2,
  Sparkles,
} from "lucide-react";
import {
  prettyJson,
  validateJson,
  type ValidationResult,
} from "@/lib/jsonTools";
import { summarizeJsonDiff } from "@/lib/jsonDiffSummary";
import {
  assertHostedDiffFits,
  buildDiffShareUrl,
  buildHostedDiffShareUrl,
  decodeDiffShare,
  friendlyShareError,
  isInlineShareTooLong,
  parseHostedDiffPayload,
  toHostedDiffPayload,
  type DiffShareState,
} from "@/lib/share";

const SAMPLE_A = `{
  "name": "monojson",
  "version": 1,
  "tags": ["json", "diff"],
  "owner": { "id": 7, "active": true }
}`;

const SAMPLE_B = `{
  "name": "monojson",
  "version": 2,
  "tags": ["json", "diff", "host"],
  "owner": { "id": 7, "active": false, "email": "a@b.co" }
}`;

type DiffViewMode = "unified" | "split";

interface LineSide {
  n: number;
  text: string;
}

interface SplitRow {
  type: "same" | "changed" | "removed" | "added" | "skip";
  left: LineSide | null;
  right: LineSide | null;
  skipCount?: number;
  hunkIndex?: number;
}

interface UnifiedLine {
  type: "same" | "added" | "removed" | "skip";
  text: string;
  n?: number;
  n2?: number;
  skipCount?: number;
  hunkIndex?: number;
}

function normalize(text: string) {
  const v = validateJson(text);
  return v.valid ? prettyJson(text) : text;
}

function buildSplitRows(parts: Change[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let leftLineNo = 1;
  let rightLineNo = 1;
  let hunkIndex = -1;
  let inHunk = false;

  const startHunk = () => {
    if (!inHunk) {
      hunkIndex++;
      inHunk = true;
    }
    return hunkIndex;
  };

  const endHunk = () => {
    inHunk = false;
  };

  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    const lines = part.value.replace(/\n$/, "").split("\n");

    if (!part.added && !part.removed) {
      endHunk();
      for (const ln of lines) {
        rows.push({
          type: "same",
          left: { n: leftLineNo++, text: ln },
          right: { n: rightLineNo++, text: ln },
        });
      }
      continue;
    }

    if (part.removed) {
      const next = parts[p + 1];
      const removedLines = lines;
      let addedLines: string[] = [];
      if (next?.added) {
        addedLines = next.value.replace(/\n$/, "").split("\n");
        p++;
      }
      const max = Math.max(removedLines.length, addedLines.length);
      for (let k = 0; k < max; k++) {
        const l = removedLines[k];
        const r = addedLines[k];
        const hi = startHunk();
        rows.push({
          type:
            l !== undefined && r !== undefined
              ? "changed"
              : l !== undefined
                ? "removed"
                : "added",
          left: l !== undefined ? { n: leftLineNo++, text: l } : null,
          right: r !== undefined ? { n: rightLineNo++, text: r } : null,
          hunkIndex: hi,
        });
      }
      continue;
    }

    if (part.added) {
      for (const ln of lines) {
        const hi = startHunk();
        rows.push({
          type: "added",
          left: null,
          right: { n: rightLineNo++, text: ln },
          hunkIndex: hi,
        });
      }
    }
  }

  return rows;
}

function buildUnifiedLines(parts: Change[]): UnifiedLine[] {
  const lines: UnifiedLine[] = [];
  let lnA = 1;
  let lnB = 1;
  let hunkIndex = -1;
  let inHunk = false;

  for (const p of parts) {
    const arr = p.value.replace(/\n$/, "").split("\n");
    if (!p.added && !p.removed) {
      inHunk = false;
      for (const text of arr) {
        lines.push({ type: "same", text, n: lnA, n2: lnB });
        lnA++;
        lnB++;
      }
      continue;
    }

    if (!inHunk) {
      hunkIndex++;
      inHunk = true;
    }

    for (const text of arr) {
      if (p.added) {
        lines.push({ type: "added", text, n: lnB++, hunkIndex });
      } else {
        lines.push({ type: "removed", text, n: lnA++, hunkIndex });
      }
    }
  }

  return lines;
}

function collapseUnchangedSplit(rows: SplitRow[]): SplitRow[] {
  const out: SplitRow[] = [];
  let sameRun = 0;

  const flushSame = () => {
    if (sameRun === 0) return;
    out.push({
      type: "skip",
      left: null,
      right: null,
      skipCount: sameRun,
    });
    sameRun = 0;
  };

  for (const row of rows) {
    if (row.type === "same") {
      sameRun++;
    } else {
      flushSame();
      out.push(row);
    }
  }
  // Trailing unchanged block omitted in changes-only mode.
  return out;
}

function collapseUnchangedUnified(lines: UnifiedLine[]): UnifiedLine[] {
  const out: UnifiedLine[] = [];
  let sameRun = 0;

  const flushSame = () => {
    if (sameRun === 0) return;
    out.push({ type: "skip", text: "", skipCount: sameRun });
    sameRun = 0;
  };

  for (const line of lines) {
    if (line.type === "same") {
      sameRun++;
    } else {
      flushSame();
      out.push(line);
    }
  }
  return out;
}

function countHunks(items: { hunkIndex?: number }[]): number {
  let max = -1;
  for (const item of items) {
    if (typeof item.hunkIndex === "number" && item.hunkIndex > max) {
      max = item.hunkIndex;
    }
  }
  return max + 1;
}

function PaneInput({
  label,
  value,
  onChange,
  validity,
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  validity: ValidationResult;
  testId: string;
}) {
  return (
    <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--line)] bg-[var(--surface-2)]">
        <span className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
          {label}
        </span>
        <span
          className={`text-xs font-mono ${
            validity.valid
              ? "text-[var(--diff-add-fg)]"
              : validity.empty
                ? "text-[var(--muted)]"
                : "text-[var(--diff-rem-fg)]"
          }`}
        >
          {validity.valid
            ? "valid"
            : validity.empty
              ? "empty"
              : `error · ln ${validity.line ?? "?"}:${validity.col ?? "?"}`}
        </span>
      </div>
      <textarea
        data-testid={testId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        className="w-full h-64 p-4 bg-transparent outline-none font-mono text-[13px] leading-6 resize-none"
        placeholder="Paste JSON here..."
      />
    </div>
  );
}

function SkipRow({ count, cols }: { count: number; cols: 1 | 2 }) {
  const label = `··· ${count} unchanged line${count === 1 ? "" : "s"} ···`;
  if (cols === 1) {
    return (
      <div className="px-4 py-1.5 text-center text-[11px] text-[var(--muted)] bg-[var(--surface-2)] border-y border-[var(--line)] select-none">
        {label}
      </div>
    );
  }
  return (
    <>
      <div className="px-3 py-1.5 text-center text-[11px] text-[var(--muted)] bg-[var(--surface-2)] border-y border-r border-[var(--line)] select-none">
        {label}
      </div>
      <div className="px-3 py-1.5 text-center text-[11px] text-[var(--muted)] bg-[var(--surface-2)] border-y border-[var(--line)] select-none">
        {label}
      </div>
    </>
  );
}

function UnifiedView({
  lines,
  activeHunk,
}: {
  lines: UnifiedLine[];
  activeHunk: number;
}) {
  return (
    <div
      data-testid="diff-scroll"
      className="font-mono text-[13px] leading-6 max-h-[60vh] overflow-auto"
    >
      {lines.map((l, i) => {
        if (l.type === "skip") {
          return <SkipRow key={`skip-${i}`} count={l.skipCount ?? 0} cols={1} />;
        }
        const isHunkStart =
          typeof l.hunkIndex === "number" &&
          (i === 0 || lines[i - 1]?.hunkIndex !== l.hunkIndex);
        const active =
          typeof l.hunkIndex === "number" && l.hunkIndex === activeHunk;
        return (
          <div
            key={i}
            data-hunk-index={isHunkStart ? l.hunkIndex : undefined}
            className={`flex items-start px-4 py-[2px] ${
              l.type === "added"
                ? "bg-[var(--diff-add-bg)]"
                : l.type === "removed"
                  ? "bg-[var(--diff-rem-bg)]"
                  : ""
            } ${active ? "diff-hunk-active" : ""}`}
          >
            <span className="w-10 text-right pr-3 text-[var(--muted)] select-none">
              {l.n ?? ""}
            </span>
            <span
              className={`w-5 select-none ${
                l.type === "added"
                  ? "text-[var(--diff-add-fg)]"
                  : l.type === "removed"
                    ? "text-[var(--diff-rem-fg)]"
                    : "text-[var(--muted)]"
              }`}
            >
              {l.type === "added" ? "+" : l.type === "removed" ? "−" : " "}
            </span>
            <pre className="whitespace-pre-wrap break-words flex-1">{l.text}</pre>
          </div>
        );
      })}
      {lines.length === 0 && (
        <div className="px-4 py-8 text-center text-[var(--muted)]">
          No differences
        </div>
      )}
    </div>
  );
}

function RowPair({
  row,
  active,
  isHunkStart,
}: {
  row: SplitRow;
  active: boolean;
  isHunkStart: boolean;
}) {
  const leftBg =
    row.type === "removed" || row.type === "changed"
      ? "bg-[var(--diff-rem-bg)]"
      : "";
  const rightBg =
    row.type === "added" || row.type === "changed"
      ? "bg-[var(--diff-add-bg)]"
      : "";
  const activeCls = active ? "diff-hunk-active" : "";

  return (
    <>
      <div
        data-hunk-index={isHunkStart ? row.hunkIndex : undefined}
        className={`flex items-start px-3 py-[2px] border-r border-[var(--line)] ${leftBg} ${activeCls}`}
      >
        <span className="w-8 text-right pr-2 text-[var(--muted)] select-none">
          {row.left?.n ?? ""}
        </span>
        <span
          className={`w-4 select-none ${
            row.type === "removed" || row.type === "changed"
              ? "text-[var(--diff-rem-fg)]"
              : "text-[var(--muted)]"
          }`}
        >
          {row.type === "removed" || row.type === "changed" ? "−" : " "}
        </span>
        <pre className="whitespace-pre-wrap break-words flex-1">
          {row.left?.text ?? ""}
        </pre>
      </div>
      <div className={`flex items-start px-3 py-[2px] ${rightBg} ${activeCls}`}>
        <span className="w-8 text-right pr-2 text-[var(--muted)] select-none">
          {row.right?.n ?? ""}
        </span>
        <span
          className={`w-4 select-none ${
            row.type === "added" || row.type === "changed"
              ? "text-[var(--diff-add-fg)]"
              : "text-[var(--muted)]"
          }`}
        >
          {row.type === "added" || row.type === "changed" ? "+" : " "}
        </span>
        <pre className="whitespace-pre-wrap break-words flex-1">
          {row.right?.text ?? ""}
        </pre>
      </div>
    </>
  );
}

function SplitView({
  rows,
  activeHunk,
}: {
  rows: SplitRow[];
  activeHunk: number;
}) {
  return (
    <div
      data-testid="diff-scroll"
      className="font-mono text-[13px] leading-6 max-h-[60vh] overflow-auto"
    >
      <div className="grid grid-cols-2">
        {rows.map((row, i) => {
          if (row.type === "skip") {
            return (
              <SkipRow key={`skip-${i}`} count={row.skipCount ?? 0} cols={2} />
            );
          }
          const isHunkStart =
            typeof row.hunkIndex === "number" &&
            (i === 0 || rows[i - 1]?.hunkIndex !== row.hunkIndex);
          const active =
            typeof row.hunkIndex === "number" && row.hunkIndex === activeHunk;
          return (
            <RowPair
              key={i}
              row={row}
              active={active}
              isHunkStart={isHunkStart}
            />
          );
        })}
      </div>
      {rows.length === 0 && (
        <div className="px-4 py-8 text-center text-[var(--muted)] col-span-2">
          No differences
        </div>
      )}
    </div>
  );
}

function applySharedState(
  state: DiffShareState,
  setters: {
    setLeft: (v: string) => void;
    setRight: (v: string) => void;
    setView: (v: DiffViewMode) => void;
    setFromShare: (v: boolean) => void;
  },
) {
  setters.setLeft(state.l);
  setters.setRight(state.r);
  setters.setView(state.v ?? "split");
  setters.setFromShare(true);
}

export default function DiffView() {
  const searchParams = useSearchParams();
  const inlineShared = useMemo(() => {
    const encoded = searchParams.get("d");
    if (!encoded) return null;
    return decodeDiffShare(encoded);
  }, [searchParams]);
  const hostedId = searchParams.get("s");

  const [left, setLeft] = useState(inlineShared?.l ?? SAMPLE_A);
  const [right, setRight] = useState(inlineShared?.r ?? SAMPLE_B);
  const [view, setView] = useState<DiffViewMode>(inlineShared?.v ?? "split");
  const [shareCopied, setShareCopied] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareError, setShareError] = useState("");
  const [fromShare, setFromShare] = useState(Boolean(inlineShared));
  const [hostLoading, setHostLoading] = useState(Boolean(hostedId));
  const [hostError, setHostError] = useState("");
  const [changesOnly, setChangesOnly] = useState(false);
  const [activeHunk, setActiveHunk] = useState(0);
  const resultRef = useRef<HTMLDivElement>(null);
  const loadedHostedId = useRef<string | null>(null);

  useEffect(() => {
    if (inlineShared) {
      applySharedState(inlineShared, {
        setLeft,
        setRight,
        setView,
        setFromShare,
      });
      setHostLoading(false);
      setHostError("");
      return;
    }

    if (!hostedId) {
      setHostLoading(false);
      return;
    }

    if (loadedHostedId.current === hostedId) return;

    let cancelled = false;
    setHostLoading(true);
    setHostError("");

    (async () => {
      try {
        const res = await fetch(`/api/host/${encodeURIComponent(hostedId)}`);
        if (!res.ok) {
          throw new Error(
            res.status === 404
              ? "Shared diff not found or expired."
              : `Failed to load shared diff (${res.status}).`,
          );
        }
        const data = await res.json();
        const parsed = parseHostedDiffPayload(data);
        if (!parsed) {
          throw new Error("This link is not a valid mono/json diff share.");
        }
        if (cancelled) return;
        loadedHostedId.current = hostedId;
        applySharedState(parsed, {
          setLeft,
          setRight,
          setView,
          setFromShare,
        });
      } catch (e) {
        if (cancelled) return;
        setHostError(e instanceof Error ? e.message : "Failed to load share.");
      } finally {
        if (!cancelled) setHostLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, inlineShared, hostedId]);

  const leftV = useMemo(() => validateJson(left), [left]);
  const rightV = useMemo(() => validateJson(right), [right]);

  const parts = useMemo(() => {
    const a = normalize(left);
    const b = normalize(right);
    return diffLines(a, b);
  }, [left, right]);

  const stats = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const p of parts) {
      const n = p.count || p.value.split("\n").length - 1 || 1;
      if (p.added) added += n;
      else if (p.removed) removed += n;
    }
    return { added, removed };
  }, [parts]);

  const unifiedLines = useMemo(() => buildUnifiedLines(parts), [parts]);
  const splitRows = useMemo(() => buildSplitRows(parts), [parts]);

  const displayUnified = useMemo(
    () => (changesOnly ? collapseUnchangedUnified(unifiedLines) : unifiedLines),
    [unifiedLines, changesOnly],
  );
  const displaySplit = useMemo(
    () => (changesOnly ? collapseUnchangedSplit(splitRows) : splitRows),
    [splitRows, changesOnly],
  );

  const hunkCount = useMemo(
    () =>
      view === "unified"
        ? countHunks(unifiedLines)
        : countHunks(splitRows),
    [view, unifiedLines, splitRows],
  );

  const structural = useMemo(() => {
    if (!leftV.valid || !rightV.valid) return null;
    return summarizeJsonDiff(leftV.value, rightV.value);
  }, [leftV, rightV]);

  useEffect(() => {
    setActiveHunk(0);
  }, [left, right, view, changesOnly]);

  const scrollToHunk = useCallback((index: number) => {
    const root = resultRef.current;
    if (!root) return;
    const el = root.querySelector(
      `[data-hunk-index="${index}"]`,
    ) as HTMLElement | null;
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, []);

  const goHunk = useCallback(
    (delta: number) => {
      if (hunkCount <= 0) return;
      setActiveHunk((prev) => {
        const next = (prev + delta + hunkCount) % hunkCount;
        requestAnimationFrame(() => scrollToHunk(next));
        return next;
      });
    },
    [hunkCount, scrollToHunk],
  );

  const share = async () => {
    setShareError("");
    const state: DiffShareState = { l: left, r: right, v: view };

    if (!isInlineShareTooLong(state)) {
      const url = buildDiffShareUrl(state);
      window.history.replaceState(null, "", url);
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1500);
      return;
    }

    setShareLoading(true);
    try {
      const payload = toHostedDiffPayload(state);
      assertHostedDiffFits(payload);

      const res = await fetch("/api/host", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.id) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Could not create a short share link.",
        );
      }
      const url = buildHostedDiffShareUrl(data.id as string);
      loadedHostedId.current = data.id as string;
      window.history.replaceState(null, "", url);
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1500);
    } catch (e) {
      const raw =
        e instanceof Error ? e.message : "Could not create share link.";
      setShareError(friendlyShareError(raw));
    } finally {
      setShareLoading(false);
    }
  };

  const totalStructural =
    structural != null
      ? structural.added + structural.removed + structural.changed
      : 0;

  return (
    <div className="flex flex-col gap-6">
      {hostLoading && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-2.5 text-xs text-[var(--muted)] flex items-center gap-2">
          <Loader2 size={14} className="animate-spin shrink-0" />
          Loading shared diff…
        </div>
      )}

      {hostError && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--diff-rem-bg)] px-4 py-2.5 text-xs text-[var(--diff-rem-fg)]">
          {hostError}
        </div>
      )}

      {fromShare && !hostLoading && !hostError && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-2.5 text-xs text-[var(--muted)] flex items-center gap-2">
          <Link2 size={14} className="text-[var(--diff-add-fg)] shrink-0" />
          Shared diff loaded from link. Edit freely or copy a new share URL.
        </div>
      )}

      {shareError && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--diff-rem-bg)] px-4 py-2.5 text-xs text-[var(--diff-rem-fg)]">
          {shareError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <PaneInput
          label="Original"
          value={left}
          onChange={(v) => {
            setFromShare(false);
            setLeft(v);
          }}
          validity={leftV}
          testId="diff-left-input"
        />
        <PaneInput
          label="Modified"
          value={right}
          onChange={(v) => {
            setFromShare(false);
            setRight(v);
          }}
          validity={rightV}
          testId="diff-right-input"
        />
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full px-3 py-1 bg-[var(--diff-add-bg)] text-[var(--diff-add-fg)] font-mono">
              +{stats.added}
            </span>
            <span className="rounded-full px-3 py-1 bg-[var(--diff-rem-bg)] text-[var(--diff-rem-fg)] font-mono">
              −{stats.removed}
            </span>
            <span
              className="rounded-full px-3 py-1 bg-[var(--surface-2)] text-[var(--muted)] font-mono text-xs"
              data-testid="diff-hunk-count"
            >
              {hunkCount === 0
                ? "identical"
                : `${hunkCount} change${hunkCount === 1 ? "" : "s"}`}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            <button
              onClick={share}
              disabled={shareLoading}
              data-testid="diff-share-btn"
              className="btn-pill-ghost"
              title="Copy a link that restores this diff"
            >
              {shareLoading ? (
                <Loader2 size={14} className="animate-spin" />
              ) : shareCopied ? (
                <Check size={14} />
              ) : (
                <Link2 size={14} />
              )}
              {shareLoading
                ? "Creating link…"
                : shareCopied
                  ? "Link copied"
                  : "Share"}
            </button>
            <button
              onClick={() => {
                setFromShare(false);
                setLeft(SAMPLE_A);
                setRight(SAMPLE_B);
              }}
              data-testid="diff-sample-btn"
              className="btn-pill-ghost"
            >
              <Sparkles size={14} /> Sample
            </button>
            <button
              onClick={() => {
                setFromShare(false);
                const t = left;
                setLeft(right);
                setRight(t);
              }}
              data-testid="diff-swap-btn"
              className="btn-pill-ghost"
            >
              <ArrowLeftRight size={14} /> Swap
            </button>
            <button
              onClick={() => {
                setFromShare(false);
                setLeft("");
                setRight("");
              }}
              data-testid="diff-clear-btn"
              className="btn-pill-ghost"
            >
              <Eraser size={14} /> Clear
            </button>

            <div className="ml-2 flex items-center rounded-full border border-[var(--line)] p-1 bg-[var(--surface-2)]">
              <button
                onClick={() => setView("unified")}
                data-testid="diff-view-unified"
                className={`btn-segment ${view === "unified" ? "btn-segment--active" : ""}`}
              >
                <Rows2 size={14} /> Unified
              </button>
              <button
                onClick={() => setView("split")}
                data-testid="diff-view-split"
                className={`btn-segment ${view === "split" ? "btn-segment--active" : ""}`}
              >
                <Columns2 size={14} /> Side-by-side
              </button>
            </div>
          </div>
        </div>

        {(structural || hunkCount > 0) && (
          <div
            data-testid="diff-summary"
            className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3 text-xs text-[var(--muted)] flex flex-col gap-2"
          >
            <p>
              {hunkCount === 0
                ? "No line differences."
                : `${hunkCount} change region${hunkCount === 1 ? "" : "s"} · ${stats.added} line${stats.added === 1 ? "" : "s"} added · ${stats.removed} line${stats.removed === 1 ? "" : "s"} removed.`}
              {structural && totalStructural > 0 && (
                <>
                  {" "}
                  JSON paths: {structural.changed} changed, {structural.added}{" "}
                  added, {structural.removed} removed.
                </>
              )}
              {structural && totalStructural === 0 && hunkCount === 0 && (
                <> Both sides parse to the same JSON value.</>
              )}
            </p>
            {structural && structural.paths.length > 0 && (
              <ul className="flex flex-wrap gap-1.5 font-mono">
                {structural.paths.map((p) => (
                  <li
                    key={`${p.kind}:${p.path}`}
                    className={`rounded-full px-2 py-0.5 ${
                      p.kind === "added"
                        ? "bg-[var(--diff-add-bg)] text-[var(--diff-add-fg)]"
                        : p.kind === "removed"
                          ? "bg-[var(--diff-rem-bg)] text-[var(--diff-rem-fg)]"
                          : "bg-[var(--surface-1)] text-[var(--fg)] border border-[var(--line)]"
                    }`}
                  >
                    {p.kind === "added" ? "+" : p.kind === "removed" ? "−" : "~"}{" "}
                    {p.path}
                  </li>
                ))}
                {totalStructural > structural.paths.length && (
                  <li className="rounded-full px-2 py-0.5 bg-[var(--surface-1)] border border-[var(--line)]">
                    +{totalStructural - structural.paths.length} more
                  </li>
                )}
              </ul>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setChangesOnly((v) => !v)}
            data-testid="diff-changes-only"
            className={`btn-pill-ghost ${changesOnly ? "btn-segment--active border-transparent" : ""}`}
            title="Show only changed lines"
          >
            <Filter size={14} />
            {changesOnly ? "Show all" : "Changes only"}
          </button>

          <div className="flex items-center gap-1 rounded-full border border-[var(--line)] p-1 bg-[var(--surface-2)]">
            <button
              onClick={() => goHunk(-1)}
              disabled={hunkCount === 0}
              data-testid="diff-prev-change"
              className="btn-segment"
              title="Previous change"
              aria-label="Previous change"
            >
              <ChevronUp size={14} />
            </button>
            <span
              className="px-2 text-[11px] font-mono text-[var(--muted)] min-w-[5.5rem] text-center"
              data-testid="diff-change-position"
            >
              {hunkCount === 0
                ? "0 of 0"
                : `${activeHunk + 1} of ${hunkCount}`}
            </span>
            <button
              onClick={() => goHunk(1)}
              disabled={hunkCount === 0}
              data-testid="diff-next-change"
              className="btn-segment"
              title="Next change"
              aria-label="Next change"
            >
              <ChevronDown size={14} />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={resultRef}
        data-testid="diff-result"
        className="rounded-3xl border border-[var(--line)] overflow-hidden bg-[var(--surface-1)]"
      >
        {view === "unified" ? (
          <UnifiedView lines={displayUnified} activeHunk={activeHunk} />
        ) : (
          <SplitView rows={displaySplit} activeHunk={activeHunk} />
        )}
      </div>
    </div>
  );
}
