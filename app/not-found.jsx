import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";

export default function NotFound() {
  return (
    <div className="aw-shell-bg flex min-h-screen items-center justify-center px-4 py-12">
      <div className="aw-card aw-card-raised w-full max-w-md p-8 text-center">
        <div
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
        >
          <ShieldAlert size={22} />
        </div>
        <p className="aw-eyebrow mt-5 justify-center">404 · Off the trajectory</p>
        <h1 className="aw-display mt-2 text-3xl font-semibold">
          This page is not on the allowlist.
        </h1>
        <p className="mt-3 text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
          The page you are looking for does not exist or may have been moved.
        </p>
        <Link href="/" className="aw-btn aw-btn-primary mt-6">
          <ArrowLeft size={15} />
          Back to home
        </Link>
      </div>
    </div>
  );
}
