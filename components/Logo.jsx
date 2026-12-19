import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export default function Logo({ href = "/", compact = false }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5" aria-label="AgentWatch home">
      <span
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
        style={{
          backgroundColor: "var(--accent)",
          color: "var(--accent-ink)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        <ShieldCheck size={19} strokeWidth={2.4} />
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[1.02rem] font-bold tracking-tight" style={{ color: "var(--ink)" }}>
            AgentWatch
          </span>
          <span
            className="mt-0.5 text-[0.6rem] font-semibold uppercase tracking-[0.16em]"
            style={{ color: "var(--muted)" }}
          >
            AI tool firewall
          </span>
        </span>
      )}
    </Link>
  );
}
