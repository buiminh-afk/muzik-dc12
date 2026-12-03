"use client";

import { useTheme } from "./ThemeContext";

export function AccentPicker({ size = "normal" }: { size?: "normal" | "compact" }) {
  const { accent, setAccent, resetAccent } = useTheme();
  return (
    <details className="relative shrink-0">
      <summary title="Màu giao diện" aria-label="Màu giao diện" className={`list-none cursor-pointer flex items-center justify-center rounded-xl bg-elevated border border-line-subtle hover:border-line-strong ${size === "compact" ? "h-9 w-9" : "h-11 w-11"}`}>
        <span className="h-5 w-5 rounded-full border border-line-strong" style={{ backgroundColor: accent }} />
      </summary>
      <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-line-strong bg-surface p-4 shadow-lg">
        <label htmlFor={`accent-color-${size}`} className="block text-sm font-semibold text-ink-primary">Màu giao diện</label>
        <p className="mt-1 text-xs text-ink-secondary">Áp dụng trên trình duyệt này.</p>
        <input id={`accent-color-${size}`} type="color" value={accent} onChange={e => setAccent(e.target.value)} className="mt-3 h-10 w-full cursor-pointer rounded-lg border border-line-subtle bg-elevated p-1" />
        <button type="button" onClick={resetAccent} className="mt-3 text-xs font-medium text-ink-secondary hover:text-ink-primary underline underline-offset-2">Khôi phục màu mặc định</button>
      </div>
    </details>
  );
}
