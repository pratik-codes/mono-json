"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Braces,
  Copy,
  Eraser,
  Hash,
  Layers,
  Minimize2,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  findDuplicateKeys,
  minifyJson,
  prettyJson,
  summarizeJson,
  validateJson,
  type DuplicateKey,
  type ValidationResult,
} from "@/lib/jsonTools";
import LineNumberTextarea from "@/components/LineNumberTextarea";

const STARTER = `{
  "user": {
    "id": 1,
    "name": "Ada",
    "name": "Linus",
    "roles": ["admin", "editor"]
  }
}`;

type StatusTone = "ok" | "err" | "muted";

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
}

function StatusCard({ validity, text }: { validity: ValidationResult; text: string }) {
  let title: string;
  let tone: StatusTone;
  let detail: string;

  if (validity.empty) {
    title = "Awaiting input";
    tone = "muted";
    detail = "Type or paste JSON to validate live.";
  } else if (validity.valid) {
    title = "Syntactically valid";
    tone = "ok";
    detail = "Your JSON parses without errors.";
  } else {
    title = "Invalid JSON";
    tone = "err";
    detail = validity.error ?? "Invalid JSON";
  }

  const summary = useMemo(
    () => (validity.valid && validity.value !== undefined ? summarizeJson(validity.value) : null),
    [validity.valid, validity.value],
  );

  const lines = useMemo(() => text.split("\n").length, [text]);
  const bytes = useMemo(() => new Blob([text]).size, [text]);

  return (
    <div
      key={tone}
      data-testid="validate-status"
      className={`panel-card status-card status status--${tone} animate-in`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className={`status-icon status-icon--${tone}`} aria-hidden="true">
            {tone === "ok" && (
              <svg viewBox="0 0 24 24" fill="none" className="status-check">
                <circle cx="12" cy="12" r="10" className="status-check__ring" />
                <path
                  d="M8 12.5l2.5 2.5L16 9.5"
                  className="status-check__mark"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            {tone === "err" && <XCircle size={18} className="status-icon__glyph" />}
            {tone === "muted" && <AlertTriangle size={18} className="status-icon__glyph status-icon__glyph--pulse" />}
          </span>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--muted)] font-medium">
              Syntax
            </p>
            <h3 className="text-sm font-semibold tracking-tight mt-0.5">{title}</h3>
          </div>
        </div>

        {tone === "ok" && summary && (
          <span className="status-badge status-badge--ok shrink-0">
            {summary.typeLabel}
          </span>
        )}
        {tone === "err" && (
          <span className="status-badge status-badge--err shrink-0 animate-shake">
            error
          </span>
        )}
      </div>

      {!validity.valid && !validity.empty && (
        <div className="mt-4 flex items-center gap-2 flex-wrap">
          <span className="status-loc font-mono text-xs rounded-full px-3 py-1 bg-[var(--diff-rem-bg)] text-[var(--diff-rem-fg)]">
            line {validity.line ?? "?"} · column {validity.col ?? "?"}
          </span>
        </div>
      )}

      <p className="mt-3 text-xs text-[var(--muted)] leading-relaxed break-words">{detail}</p>

      {tone === "ok" && summary && (
        <dl className="status-stats mt-4 grid grid-cols-3 gap-2">
          <div className="status-stat">
            <dt className="status-stat__label">
              <Layers size={11} aria-hidden="true" />
              Lines
            </dt>
            <dd className="status-stat__value font-mono">{lines}</dd>
          </div>
          <div className="status-stat">
            <dt className="status-stat__label">
              <Hash size={11} aria-hidden="true" />
              Nodes
            </dt>
            <dd className="status-stat__value font-mono">{summary.nodes}</dd>
          </div>
          <div className="status-stat">
            <dt className="status-stat__label">
              <Braces size={11} aria-hidden="true" />
              Size
            </dt>
            <dd className="status-stat__value font-mono">{formatBytes(bytes)}</dd>
          </div>
        </dl>
      )}

      {tone === "muted" && (
        <div className="mt-4 h-1 rounded-full bg-[var(--surface-2)] overflow-hidden">
          <div className="status-idle-bar h-full w-1/3 rounded-full bg-[var(--line)]" />
        </div>
      )}
    </div>
  );
}

function DupesCard({ dupes }: { dupes: DuplicateKey[] }) {
  const count = dupes.length;

  return (
    <div
      data-testid="validate-dupes"
      className="panel-card animate-in animate-in--delay-1"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold tracking-tight">Duplicate keys</h3>
        <span
          className={`text-xs font-mono rounded-full px-2.5 py-0.5 transition-colors duration-300 ${
            count
              ? "bg-[var(--diff-rem-bg)] text-[var(--diff-rem-fg)]"
              : "bg-[var(--surface-2)] text-[var(--muted)]"
          }`}
        >
          {count}
        </span>
      </div>
      {count === 0 ? (
        <p className="mt-3 text-xs text-[var(--muted)]">
          No duplicate keys detected.
        </p>
      ) : (
        <ul className="mt-3 space-y-2 max-h-56 overflow-auto pr-1">
          {dupes.map((d, i) => (
            <li
              key={i}
              className="text-xs font-mono animate-in"
              style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}
            >
              <div className="flex items-center gap-2">
                <span className="rounded-full px-2 py-0.5 bg-[var(--diff-rem-bg)] text-[var(--diff-rem-fg)]">
                  ln {d.line}:{d.col}
                </span>
                <span className="text-[var(--fg)] truncate">
                  &quot;{d.key}&quot;
                </span>
              </div>
              <div className="mt-1 text-[var(--muted)]">
                in <span className="text-[var(--fg)]">{d.path}</span> · first at
                ln {d.firstLine}:{d.firstCol}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TipsCard() {
  return (
    <div className="panel-card animate-in animate-in--delay-2">
      <h3 className="text-sm font-semibold tracking-tight">Notes</h3>
      <ul className="mt-3 text-xs text-[var(--muted)] space-y-1.5 list-disc list-inside">
        <li>Duplicate keys are silently overwritten by parsers.</li>
        <li>Validation runs on every keystroke.</li>
        <li>Format / Minify operate on the current buffer.</li>
      </ul>
    </div>
  );
}

export default function ValidateView() {
  const [text, setText] = useState(STARTER);
  const [copied, setCopied] = useState(false);

  const validity = useMemo(() => validateJson(text), [text]);
  const dupes = useMemo(() => findDuplicateKeys(text), [text]);
  const dupeLines = useMemo(() => dupes.map((d) => d.line), [dupes]);

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in">
      <div className="lg:col-span-2 panel-card panel-card--editor overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--line)] bg-[var(--surface-2)]">
          <span className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
            JSON input
          </span>
          <div className="flex items-center gap-1">
            <button
              data-testid="validate-pretty-btn"
              onClick={() => setText(prettyJson(text))}
              className="btn-pill-ghost btn-pill-ghost--xs"
            >
              <Sparkles size={12} /> Format
            </button>
            <button
              data-testid="validate-minify-btn"
              onClick={() => setText(minifyJson(text))}
              className="btn-pill-ghost btn-pill-ghost--xs"
            >
              <Minimize2 size={12} /> Minify
            </button>
            <button
              data-testid="validate-copy-btn"
              onClick={copy}
              className={`btn-pill-ghost btn-pill-ghost--xs ${copied ? "btn-pill-ghost--success" : ""}`}
            >
              <Copy size={12} /> {copied ? "Copied" : "Copy"}
            </button>
            <button
              data-testid="validate-clear-btn"
              onClick={() => setText("")}
              className="btn-pill-ghost btn-pill-ghost--xs"
            >
              <Eraser size={12} /> Clear
            </button>
          </div>
        </div>
        <LineNumberTextarea
          value={text}
          onChange={setText}
          validity={validity}
          testId="validate-input"
          highlightLines={dupeLines}
        />
      </div>

      <div className="space-y-4">
        <StatusCard validity={validity} text={text} />
        <DupesCard dupes={dupes} />
        <TipsCard />
      </div>
    </div>
  );
}
