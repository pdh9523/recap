"use client";

import { useState } from "react";
import { formatDuration, parseDuration } from "@/lib/format";

const base = "min-w-0 rounded-lg bg-zinc-900 px-3 py-2.5 text-sm outline-none ring-1 focus:ring-zinc-500";

/**
 * 숫자/시간 입력. 입력 중에는 글자 그대로 유지하고, 해석 가능할 때만 값을 올린다.
 * 시간은 "1:23:45", "12:34.56", "90"(초) 형식을 받는다.
 */
export function ValueInput({
  value,
  mode,
  onChange,
  className = "",
  placeholder,
  allowEmpty = false,
}: {
  value: number | undefined;
  mode: "count" | "time";
  onChange: (v: number | undefined) => void;
  className?: string;
  placeholder?: string;
  allowEmpty?: boolean;
}) {
  const show = (v: number | undefined) => (v === undefined ? "" : mode === "time" ? formatDuration(v) : String(v));
  const [text, setText] = useState(show(value));
  const [invalid, setInvalid] = useState(false);

  function handle(next: string) {
    setText(next);
    if (next.trim() === "") {
      setInvalid(!allowEmpty);
      if (allowEmpty) onChange(undefined);
      return;
    }
    const parsed = mode === "time" ? parseDuration(next) : /^\d+$/.test(next.trim()) ? Number(next) : null;
    setInvalid(parsed === null);
    if (parsed !== null) onChange(parsed);
  }

  return (
    <input
      className={`${base} ${invalid ? "ring-red-500/70" : "ring-zinc-800"} ${className}`}
      inputMode={mode === "time" ? "text" : "numeric"}
      value={text}
      onChange={(e) => handle(e.target.value)}
      onBlur={() => {
        if (!invalid) setText(show(value));
      }}
      placeholder={placeholder}
    />
  );
}
