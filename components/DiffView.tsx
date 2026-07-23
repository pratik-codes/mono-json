"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { diffLines, type Change } from "diff";
import {
  ArrowLeftRight,
  Check,
  Columns2,
  Eraser,
  Link2,
  Rows2,
  Sparkles,
} from "lucide-react";
import {
  prettyJson,
  validateJson,
  type ValidationResult,
} from "@/lib/jsonTools";
import {
  buildDiffShareUrl,
  decodeDiffShare,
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
  type: "same" | "changed" | "removed" | "added";
  left: LineSide | null;
  right: LineSide | null;
}

interface UnifiedLine {
  type: "same" | "added" | "removed";
  text: string;
  n?: number;
  n2?: number;
}

function normalize(text: string) {
  const v = validateJson(text);
  return v.valid ? prettyJson(text) : text;
}

function buildSplitRows(parts: Change[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let leftLineNo = 1;
  let rightLineNo = 1;

  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    const lines = part.value.replace(/\n$/, "").split("\n");

    if (!part.added && !part.removed) {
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
        rows.push({
          type:
            l !== undefined && r !== undefined
              ? "changed"
              : l !== undefined
                ? "removed"
                : "added",
          left: l !== undefined ? { n: leftLineNo++, text: l } : null,
          right: r !== undefined ? { n: rightLineNo++, text: r } : null,
        });
      }
      continue;
    }

    if (part.added) {
      for (const ln of lines) {
        rows.push({
          type: "added",
          left: null,
          right: { n: rightLineNo++, text: ln },
        });
      }
    }
  }

  return rows;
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

function UnifiedView({ parts }: { parts: Change[] }) {
  const lines: UnifiedLine[] = [];
  let lnA = 1;
  let lnB = 1;

  parts.forEach((p) => {
    const arr = p.value.replace(/\n$/, "").split("\n");
    arr.forEach((text) => {
      if (p.added) {
        lines.push({ type: "added", text, n: lnB++ });
      } else if (p.removed) {
        lines.push({ type: "removed", text, n: lnA++ });
      } else {
        lines.push({ type: "same", text, n: lnA, n2: lnB });
        lnA++;
        lnB++;
      }
    });
  });

  return (
    <div className="font-mono text-[13px] leading-6 max-h-[60vh] overflow-auto">
      {lines.map((l, i) => (
        <div
          key={i}
          className={`flex items-start px-4 py-[2px] ${
            l.type === "added"
              ? "bg-[var(--diff-add-bg)]"
              : l.type === "removed"
                ? "bg-[var(--diff-rem-bg)]"
                : ""
          }`}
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
      ))}
    </div>
  );
}

function RowPair({ row }: { row: SplitRow }) {
  const leftBg =
    row.type === "removed" || row.type === "changed"
      ? "bg-[var(--diff-rem-bg)]"
      : "";
  const rightBg =
    row.type === "added" || row.type === "changed"
      ? "bg-[var(--diff-add-bg)]"
      : "";

  return (
    <>
      <div
        className={`flex items-start px-3 py-[2px] border-r border-[var(--line)] ${leftBg}`}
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
      <div className={`flex items-start px-3 py-[2px] ${rightBg}`}>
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

function SplitView({ rows }: { rows: SplitRow[] }) {
  return (
    <div className="font-mono text-[13px] leading-6 max-h-[60vh] overflow-auto">
      <div className="grid grid-cols-2">
        {rows.map((row, i) => (
          <RowPair key={i} row={row} />
        ))}
      </div>
      {rows.length === 0 && (
        <div className="px-4 py-8 text-center text-[var(--muted)]">
          No differences
        </div>
      )}
    </div>
  );
}

function readSharedDiff(searchParams: URLSearchParams): DiffShareState | null {
  const encoded = searchParams.get("d");
  if (!encoded) return null;
  return decodeDiffShare(encoded);
}

export default function DiffView() {
  const searchParams = useSearchParams();
  const shared = readSharedDiff(searchParams);

  const [left, setLeft] = useState(shared?.l ?? SAMPLE_A);
  const [right, setRight] = useState(shared?.r ?? SAMPLE_B);
  const [view, setView] = useState<DiffViewMode>(shared?.v ?? "split");
  const [shareCopied, setShareCopied] = useState(false);
  const [fromShare, setFromShare] = useState(Boolean(shared));

  useEffect(() => {
    const next = readSharedDiff(searchParams);
    if (!next) return;
    setLeft(next.l);
    setRight(next.r);
    setView(next.v ?? "split");
    setFromShare(true);
  }, [searchParams]);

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

  const splitRows = useMemo(
    () => (view === "split" ? buildSplitRows(parts) : []),
    [parts, view],
  );

  const share = async () => {
    const url = buildDiffShareUrl({ l: left, r: right, v: view });
    window.history.replaceState(null, "", url);
    await navigator.clipboard.writeText(url);
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 1500);
  };

  return (
    <div className="flex flex-col gap-6">
      {fromShare && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] px-4 py-2.5 text-xs text-[var(--muted)] flex items-center gap-2">
          <Link2 size={14} className="text-[var(--diff-add-fg)] shrink-0" />
          Shared diff loaded from link. Edit freely or copy a new share URL.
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <span className="rounded-full px-3 py-1 bg-[var(--diff-add-bg)] text-[var(--diff-add-fg)] font-mono">
            +{stats.added}
          </span>
          <span className="rounded-full px-3 py-1 bg-[var(--diff-rem-bg)] text-[var(--diff-rem-fg)] font-mono">
            −{stats.removed}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          <button
            onClick={share}
            data-testid="diff-share-btn"
            className="btn-pill-ghost"
            title="Copy a link that restores this diff"
          >
            {shareCopied ? <Check size={14} /> : <Link2 size={14} />}
            {shareCopied ? "Link copied" : "Share"}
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

      <div
        data-testid="diff-result"
        className="rounded-3xl border border-[var(--line)] overflow-hidden bg-[var(--surface-1)]"
      >
        {view === "unified" ? (
          <UnifiedView parts={parts} />
        ) : (
          <SplitView rows={splitRows} />
        )}
      </div>
    </div>
  );
}
