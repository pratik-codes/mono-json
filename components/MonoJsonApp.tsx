"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Cloud,
  GitCompare,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import DiffView from "@/components/DiffView";
import ValidateView from "@/components/ValidateView";
import HostView from "@/components/HostView";

type Tab = "diff" | "validate" | "host";
type Theme = "light" | "dark";

function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>("dark");

  useEffect(() => {
    const saved = localStorage.getItem("mj-theme");
    if (saved === "light" || saved === "dark") {
      setThemeState(saved);
      return;
    }
    const prefersLight =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: light)").matches;
    setThemeState(prefersLight ? "light" : "dark");
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.dataset.theme = theme;
    localStorage.setItem("mj-theme", theme);
  }, [theme]);

  return [theme, setThemeState];
}

const TABS: { id: Tab; label: string; icon: typeof GitCompare }[] = [
  { id: "diff", label: "Diff", icon: GitCompare },
  { id: "validate", label: "Validate", icon: ShieldCheck },
  { id: "host", label: "Host", icon: Cloud },
];

function tabFromParams(params: URLSearchParams): Tab {
  const tab = params.get("tab");
  if (tab === "validate" || tab === "host") return tab;
  if (params.get("d") || params.get("s")) return "diff";
  return "diff";
}

export default function MonoJsonApp() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [theme, setTheme] = useTheme();
  const [tab, setTabState] = useState<Tab>(() => tabFromParams(searchParams));

  useEffect(() => {
    setTabState(tabFromParams(searchParams));
  }, [searchParams]);

  const setTab = useCallback(
    (next: Tab) => {
      setTabState(next);
      const params = new URLSearchParams(window.location.search);
      params.set("tab", next);
      if (next !== "diff") {
        params.delete("d");
        params.delete("s");
      }
      const qs = params.toString();
      router.replace(qs ? `/?${qs}` : "/", { scroll: false });
    },
    [router],
  );

  return (
    <div className="App min-h-screen bg-[var(--bg)] text-[var(--fg)] transition-colors">
      <div className="noise" aria-hidden="true" />
      <div className="relative max-w-[1400px] mx-auto px-6 md:px-10 py-10">
        <header className="flex items-center justify-between mb-12">
          <div className="flex items-baseline gap-3" data-testid="app-title">
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight font-display">
              mono<span className="text-[var(--accent)]">/</span>json
            </h1>
            <span className="hidden md:inline text-xs uppercase tracking-[0.22em] text-[var(--muted)]">
              diff · validate · host
            </span>
          </div>
          <button
            data-testid="theme-toggle"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="theme-toggle rounded-full border border-[var(--line)] bg-[var(--surface-1)] p-2.5 hover:bg-[var(--surface-2)]"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </header>

        <nav className="flex justify-center mb-10">
          <div className="inline-flex items-center rounded-full border border-[var(--line)] bg-[var(--surface-1)] p-1.5 shadow-[0_0_0_1px_rgba(0,0,0,0.02)]">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  data-testid={`tab-${t.id}`}
                  onClick={() => setTab(t.id)}
                  className={`tab-pill ${active ? "tab-pill--active" : ""}`}
                >
                  <Icon size={14} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <main key={tab} className="view-enter">
          {tab === "diff" && <DiffView />}
          {tab === "validate" && <ValidateView />}
          {tab === "host" && <HostView />}
        </main>

        <footer className="mt-16 pt-8 border-t border-[var(--line)] text-xs text-[var(--muted)] flex items-center justify-between flex-wrap gap-2">
          <span>Local-first · everything except hosting runs in your browser.</span>
          <span className="font-mono">v1.0</span>
        </footer>
      </div>
    </div>
  );
}
