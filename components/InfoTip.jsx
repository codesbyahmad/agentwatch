import { useId } from "react";

export default function InfoTip({
  label,
  children,
  align = "center",
  className = "",
}) {
  const tooltipId = useId();
  const alignClass =
    align === "left"
      ? "left-0"
      : align === "right"
        ? "right-0"
        : "left-1/2 -translate-x-1/2";

  return (
    <span className={`group relative inline-flex shrink-0 align-middle ${className}`}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={tooltipId}
        className="inline-flex h-[1.05rem] w-[1.05rem] items-center justify-center rounded-full border text-[0.62rem] font-bold leading-none transition-colors"
        style={{
          borderColor: "var(--line-strong)",
          color: "var(--muted)",
          backgroundColor: "var(--surface)",
        }}
      >
        ?
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className={`pointer-events-none absolute bottom-full z-40 mb-2 w-60 rounded-xl border p-3 text-left text-xs font-normal normal-case leading-relaxed tracking-normal opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 ${alignClass}`}
        style={{
          borderColor: "var(--line)",
          backgroundColor: "var(--surface)",
          color: "var(--ink-soft)",
          boxShadow: "var(--shadow)",
        }}
      >
        {children}
      </span>
    </span>
  );
}
