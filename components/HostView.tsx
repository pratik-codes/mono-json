"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Copy,
  ExternalLink,
  History,
  Loader2,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { prettyJson, validateJson } from "@/lib/jsonTools";
import {
  loadHostHistory,
  removeHostHistory,
  upsertHostHistory,
  type HostHistoryEntry,
} from "@/lib/hostHistory";
import { isLocalOrigin, previewHostUrl } from "@/lib/hostUrl";

const STARTER = `{
  "hello": "world",
  "from": "monojson",
  "items": [1, 2, 3]
}`;

function formatWhen(ts: number) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(ts);
}

export default function HostView() {
  const [text, setText] = useState(STARTER);
  const [loading, setLoading] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [activeBlobId, setActiveBlobId] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [history, setHistory] = useState<HostHistoryEntry[]>([]);

  const refreshHistory = useCallback(() => {
    setHistory(loadHostHistory());
  }, []);

  useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

  const validity = useMemo(() => validateJson(text), [text]);
  const isUpdate = Boolean(activeBlobId && activeKey);
  const previewUrl = activeBlobId ? previewHostUrl(activeBlobId) : "";
  const onLocalhost = isLocalOrigin();

  const persistResult = (
    id: string,
    fetchUrl: string,
    content: string,
    key?: string,
  ) => {
    upsertHostHistory({ id, url: fetchUrl, content, key });
    refreshHistory();
    setActiveBlobId(id);
    if (key) setActiveKey(key);
    setUrl(fetchUrl);
  };

  const upload = async () => {
    setError("");
    if (!isUpdate) setUrl("");
    if (!validity.valid) {
      setError("Fix JSON syntax before hosting.");
      return;
    }
    if (activeBlobId && !activeKey) {
      setError(
        "This history entry has no edit key (legacy host). Click New, then Host JSON.",
      );
      return;
    }
    setLoading(true);
    try {
      const payload = JSON.parse(prettyJson(text));
      const endpoint = isUpdate
        ? `/api/host/${activeBlobId}`
        : "/api/host";
      const res = await fetch(endpoint, {
        method: isUpdate ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: isUpdate
          ? JSON.stringify({ data: payload, key: activeKey })
          : JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          typeof data.detail === "string" ? data.detail : "Upload failed.",
        );
      }
      if (!data.url || !data.id) throw new Error("Upstream did not return a URL.");
      persistResult(
        data.id,
        data.url,
        prettyJson(text),
        typeof data.key === "string" ? data.key : activeKey ?? undefined,
      );
    } catch (e) {
      const detail = e instanceof Error ? e.message : "Upload failed.";
      setError(detail);
      if (
        isUpdate &&
        (detail.includes("no longer exists") || detail.includes("invalid"))
      ) {
        setActiveBlobId(null);
        setActiveKey(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const loadEntry = (entry: HostHistoryEntry) => {
    setText(entry.content);
    setActiveBlobId(entry.id);
    setActiveKey(entry.key ?? null);
    setUrl(entry.url);
    setError(
      entry.key
        ? ""
        : "This entry was hosted before edit keys were stored. Re-host with New to enable updates.",
    );
  };

  const startNew = () => {
    setActiveBlobId(null);
    setActiveKey(null);
    setUrl("");
    setError("");
    setText(STARTER);
  };

  const removeEntry = (id: string) => {
    removeHostHistory(id);
    refreshHistory();
    if (activeBlobId === id) {
      setActiveBlobId(null);
      setActiveKey(null);
      setUrl("");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 rounded-3xl border border-[var(--line)] bg-[var(--surface-1)] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--line)] bg-[var(--surface-2)]">
          <div className="flex items-center gap-2">
            <span className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
              Payload
            </span>
            {isUpdate && (
              <span className="text-[10px] uppercase tracking-wider rounded-full px-2 py-0.5 bg-[var(--surface-1)] border border-[var(--line)] text-[var(--muted)]">
                editing hosted blob
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isUpdate && (
              <button
                type="button"
                onClick={startNew}
                className="btn-pill-ghost btn-pill-ghost--xs"
              >
                <Plus size={12} /> New
              </button>
            )}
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
        </div>
        <textarea
          data-testid="host-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          placeholder="Paste the JSON you want to host..."
          className="w-full h-[55vh] p-4 bg-transparent outline-none font-mono text-[13px] leading-6 resize-none"
        />
      </div>

      <div className="space-y-4">
        <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface-1)] p-5">
          <h3 className="text-sm font-semibold tracking-tight flex items-center gap-2">
            <ShieldCheck size={16} /> Anonymous hosting
          </h3>
          <p className="mt-2 text-xs text-[var(--muted)] leading-relaxed">
            JSON is stored via{" "}
            <a
              href="https://jsonstorage.com"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2"
            >
              jsonstorage.com
            </a>
            . The share URL returns raw JSON in browser tabs, curl, and fetch
            from anywhere. Free bins expire 30 days after the last write.
          </p>
          <button
            data-testid="host-upload-btn"
            onClick={upload}
            disabled={loading || !validity.valid}
            className="mt-4 btn-pill-primary w-full justify-center"
          >
            {loading ? (
              <Loader2 size={14} className="animate-spin" />
            ) : isUpdate ? (
              <Pencil size={14} />
            ) : (
              <Upload size={14} />
            )}
            {loading
              ? isUpdate
                ? "Updating..."
                : "Hosting..."
              : isUpdate
                ? "Update hosted JSON"
                : "Host JSON"}
          </button>
        </div>

        <div
          data-testid="host-status"
          className="rounded-3xl border border-[var(--line)] bg-[var(--surface-1)] p-5 min-h-[120px]"
        >
          <h3 className="text-sm font-semibold tracking-tight">Result</h3>
          {!url && !error && (
            <p className="mt-2 text-xs text-[var(--muted)]">
              Your raw URL will appear here.
            </p>
          )}
          {error && (
            <div className="mt-3 flex items-start gap-2">
              <AlertTriangle
                size={14}
                className="text-[var(--diff-rem-fg)] mt-0.5"
              />
              <p className="text-xs text-[var(--diff-rem-fg)] break-words">
                {error}
              </p>
            </div>
          )}
          {url && (
            <div className="mt-3 space-y-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--muted)] mb-1.5">
                  Share URL
                </p>
                <div
                  data-testid="host-result-url"
                  className="font-mono text-[12px] rounded-2xl border border-[var(--line)] p-3 bg-[var(--surface-2)] break-all"
                >
                  {url}
                </div>
                <p className="mt-1.5 text-[10px] text-[var(--muted)]">
                  Works globally:{" "}
                  <code className="font-mono">curl &quot;{url}&quot;</code>
                </p>
              </div>
              {previewUrl && onLocalhost && (
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--muted)] mb-1.5">
                    Local preview
                  </p>
                  <div className="font-mono text-[12px] rounded-2xl border border-[var(--line)] p-3 bg-[var(--surface-2)] break-all">
                    {previewUrl}
                  </div>
                </div>
              )}
              <div className="flex gap-2 flex-wrap">
                <button
                  data-testid="host-copy-btn"
                  onClick={copy}
                  className="btn-pill-ghost flex-1 justify-center min-w-[120px]"
                >
                  <Copy size={14} /> {copied ? "Copied" : "Copy URL"}
                </button>
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-pill-ghost flex-1 justify-center min-w-[120px]"
                >
                  <ExternalLink size={14} /> Open
                </a>
                {previewUrl && onLocalhost && (
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-pill-ghost flex-1 justify-center min-w-[120px]"
                  >
                    <ExternalLink size={14} /> Local preview
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        <div
          data-testid="host-history"
          className="rounded-3xl border border-[var(--line)] bg-[var(--surface-1)] p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold tracking-tight flex items-center gap-2">
              <History size={16} /> Local history
            </h3>
            <span className="text-xs font-mono rounded-full px-2.5 py-0.5 bg-[var(--surface-2)] text-[var(--muted)]">
              {history.length}
            </span>
          </div>
          <p className="mt-2 text-xs text-[var(--muted)]">
            Stored in this browser only. Select an entry to edit and push updates
            to the same URL.
          </p>
          {history.length === 0 ? (
            <p className="mt-4 text-xs text-[var(--muted)]">
              No hosted URLs yet.
            </p>
          ) : (
            <ul className="mt-4 space-y-2 max-h-64 overflow-auto pr-1">
              {history.map((entry) => {
                const active = entry.id === activeBlobId;
                return (
                  <li
                    key={entry.id}
                    className={`rounded-2xl border p-3 transition-colors ${
                      active
                        ? "border-[var(--fg)] bg-[var(--surface-2)]"
                        : "border-[var(--line)] hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => loadEntry(entry)}
                      className="w-full text-left"
                    >
                      <div className="font-mono text-[11px] break-all text-[var(--fg)]">
                        {entry.url}
                      </div>
                      <div className="mt-1 text-[10px] text-[var(--muted)]">
                        updated {formatWhen(entry.updatedAt)}
                      </div>
                    </button>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => loadEntry(entry)}
                        className="btn-pill-ghost btn-pill-ghost--xs flex-1 justify-center"
                      >
                        <Pencil size={12} /> Edit
                      </button>
                      <a
                        href={entry.url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-pill-ghost btn-pill-ghost--xs flex-1 justify-center"
                      >
                        <ExternalLink size={12} /> Open
                      </a>
                      <button
                        type="button"
                        onClick={() => removeEntry(entry.id)}
                        className="btn-pill-ghost btn-pill-ghost--xs"
                        aria-label="Remove from history"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
