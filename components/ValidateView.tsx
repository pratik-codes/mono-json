"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eraser,
  Minimize2,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  findDuplicateKeys,
  minifyJson,
  prettyJson,
  validateJson,
  type DuplicateKey,
  type ValidationResult,
} from "@/lib/jsonTools";

const STARTER = `{
  "user": {
    "id": 1,
    "name": "Ada",
    "name": "Linus",
    "roles": ["admin", "editor"]
  }
}`;

function StatusCard({ validity }: { validity: ValidationResult }) {
  let icon: React.ReactNode;
  let title: string;
  let tone: "ok" | "err" | "muted";
  let detail: string;

  if (validity.empty) {
    icon = <AlertTriangle size={18} />;
    title = "Awaiting input";
    tone = "muted";
    detail = "Type or paste JSON to validate live.";
  } else if (validity.valid) {
    icon = <CheckCircle2 size={18} />;
    title = "Syntactically valid";
    tone = "ok";
    detail = "Your JSON parses without errors.";
  } else {
    icon = <XCircle size={18} />;
    title = "Invalid JSON";
    tone = "err";
    detail = validity.error ?? "Invalid JSON";
  }

  return (
    <div
      data-testid="validate-status"
      className={`rounded-3xl border border-[var(--line)] bg-[var(--surface-1)] p-5 status status--${tone}`}
    >
      <div className="flex items-center gap-2">
        <span className="status-icon">{icon}</span>
        <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
      </div>
      {!validity.valid && !validity.empty && (
        <div className="mt-3 font-mono text-xs rounded-full inline-block px-3 py-1 bg-[var(--diff-rem-bg)] text-[var(--diff-rem-fg)]">
          line {validity.line ?? "?"} · column {validity.col ?? "?"}
        </div>
      )}
      <p className="mt-3 text-xs text-[var(--muted)] leading-relaxed break-words">
        {detail}
      </p>
    </div>
  );
}

function DupesCard({ dupes }: { dupes: DuplicateKey[] }) {
  const count = dupes.length;

  return (
    <div
      data-testid="validate-dupes"
      className="rounded-3xl border border-[var(--line)] bg-[var(--surface-1)] p-5"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold tracking-tight">Duplicate keys</h3>
        <span
          className={`text-xs font-mono rounded-full px-2.5 py-0.5 ${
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
            <li key={i} className="text-xs font-mono">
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
    <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface-1)] p-5">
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

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 rounded-3xl border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden">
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
              className="btn-pill-ghost btn-pill-ghost--xs"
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
        <textarea
          data-testid="validate-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          placeholder="Paste JSON here..."
          className="w-full h-[60vh] p-4 bg-transparent outline-none font-mono text-[13px] leading-6 resize-none"
        />
      </div>

      <div className="space-y-4">
        <StatusCard validity={validity} />
        <DupesCard dupes={dupes} />
        <TipsCard />
      </div>
    </div>
  );
}
