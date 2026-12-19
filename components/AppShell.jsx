"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bot,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import Logo from "./Logo";
import InfoTip from "./InfoTip";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/agents", label: "Agents", icon: Bot },
  { href: "/events", label: "Events", icon: Activity },
];

function initialsFromName(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "AW";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function AppShell({ user, children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Clearing the client session is still the right next step.
    }
    router.replace("/login");
    router.refresh();
  }

  const initials = initialsFromName(user?.name);

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-5 pt-6">
        <Logo href="/dashboard" />
      </div>

      <nav className="flex-1 space-y-1 px-3" aria-label="Primary">
        <p
          className="px-3 pb-2 text-[0.65rem] font-bold uppercase tracking-[0.14em]"
          style={{ color: "var(--muted)" }}
        >
          Workspace
        </p>
        {NAV_ITEMS.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`aw-nav-link ${active ? "aw-nav-link-active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={17} strokeWidth={active ? 2.3 : 2} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="p-4">
        <div className="aw-card-soft p-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
            >
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{user?.name}</p>
              <p className="truncate text-xs" style={{ color: "var(--muted)" }}>
                {user?.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="aw-btn aw-btn-ghost aw-btn-sm mt-2 w-full justify-start"
          >
            {loggingOut ? (
              <Loader2 size={14} className="aw-spin" />
            ) : (
              <LogOut size={14} />
            )}
            {loggingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
        <div
          className="mt-3 flex items-center gap-2 px-1 text-[0.68rem] leading-relaxed"
          style={{ color: "var(--muted)" }}
        >
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: "var(--ok)" }}
            aria-hidden="true"
          />
          <span className="font-medium" style={{ color: "var(--ink-soft)" }}>
            Live AI tool firewall
          </span>
          <InfoTip label="What AgentWatch checks" align="left">
            Every tool call is HMAC-signed, redacted, checked by policy and a
            fail-closed judge, then stored in a SHA-256 hash chain.
          </InfoTip>
        </div>
      </div>
    </div>
  );

  return (
    <div className="aw-shell-bg min-h-screen">
      <aside
        className="aw-sidebar fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r lg:block"
        style={{ borderColor: "var(--line)" }}
      >
        {sidebarContent}
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="absolute inset-0 cursor-default"
            style={{ backgroundColor: "rgba(6, 9, 18, 0.55)", backdropFilter: "blur(2px)" }}
            onClick={() => setMenuOpen(false)}
          />
          <div
            className="aw-sidebar aw-fade-up absolute inset-y-0 left-0 w-[280px] max-w-[86vw] border-r"
            style={{ borderColor: "var(--line)", backgroundColor: "var(--surface)" }}
          >
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="aw-btn aw-btn-ghost aw-btn-sm absolute right-3 top-4"
              aria-label="Close navigation menu"
            >
              <X size={16} />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      <div className="lg:pl-[260px]">
        <header
          className="aw-sidebar sticky top-0 z-20 flex items-center justify-between gap-3 border-b px-4 py-3 lg:hidden"
          style={{ borderColor: "var(--line)" }}
        >
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="aw-btn aw-btn-ghost aw-btn-sm"
            aria-label="Open navigation menu"
          >
            <Menu size={19} />
          </button>
          <Logo href="/dashboard" compact />
          <div
            className="flex h-8 w-8 items-center justify-center rounded-full text-[0.68rem] font-bold"
            style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
            title={user?.email}
          >
            {initials}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
