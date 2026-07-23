"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import type { ValidationResult } from "@/lib/jsonTools";

const LINE_HEIGHT_PX = 24;

interface LineNumberTextareaProps {
  value: string;
  onChange: (value: string) => void;
  validity: ValidationResult;
  testId: string;
  placeholder?: string;
  className?: string;
  highlightLines?: number[];
}

export default function LineNumberTextarea({
  value,
  onChange,
  validity,
  testId,
  placeholder = "Paste JSON here...",
  className = "h-[60vh]",
  highlightLines = [],
}: LineNumberTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const lineCount = useMemo(() => Math.max(1, value.split("\n").length), [value]);

  const lines = useMemo(
    () => Array.from({ length: lineCount }, (_, i) => i + 1),
    [lineCount],
  );

  const errorLine =
    !validity.valid && !validity.empty ? validity.line : undefined;

  const highlighted = useMemo(() => {
    const set = new Set(highlightLines);
    if (errorLine) set.add(errorLine);
    return set;
  }, [errorLine, highlightLines]);

  const syncScroll = useCallback(() => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  }, []);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!errorLine || !ta) return;
    const target = (errorLine - 1) * LINE_HEIGHT_PX;
    const viewMid = ta.clientHeight / 2 - LINE_HEIGHT_PX;
    ta.scrollTop = Math.max(0, target - viewMid);
    syncScroll();
  }, [errorLine, syncScroll]);

  return (
    <div className={`line-editor ${className}`}>
      <div ref={gutterRef} className="line-editor__gutter" aria-hidden="true">
        {lines.map((n) => (
          <div
            key={n}
            className={`line-editor__num${
              n === errorLine
                ? " line-editor__num--error"
                : highlighted.has(n)
                  ? " line-editor__num--warn"
                  : ""
            }`}
          >
            {n}
          </div>
        ))}
      </div>
      <textarea
        ref={textareaRef}
        data-testid={testId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onScroll={syncScroll}
        spellCheck={false}
        placeholder={placeholder}
        className="line-editor__input editor-textarea"
      />
    </div>
  );
}
