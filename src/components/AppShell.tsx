"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { flushPending } from "@/client/api";

const MAIN = [
  { href: "/today", label: "Hôm nay", icon: "M4 11l8-7 8 7v9H4z M10 20v-6h4v6" },
  { href: "/review", label: "Ôn tập", icon: "M4 12a8 8 0 1 0 3-6.2 M4 4v4h4" },
  { href: "/hanzi", label: "Sổ tay", icon: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M5 17a3 3 0 0 1 3-3h11" },
  { href: "/progress", label: "Tiến trình", icon: "M4 20V10 M10 20V4 M16 20v-7 M22 20H2" },
];
const MORE = [
  { href: "/roadmap", label: "Lộ trình" },
  { href: "/listen-speak", label: "Nghe và nói" },
  { href: "/read-write", label: "Đọc và viết" },
  { href: "/tutor", label: "Gia sư AI" },
  { href: "/settings", label: "Cài đặt và dữ liệu" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const activePath = path.startsWith("/words/") ? "/hanzi" : path;
  const [more, setMore] = useState(false);
  useEffect(() => {
    flushPending().catch(() => {});
  }, []);
  useEffect(() => setMore(false), [path]);
  const bare = path === "/onboarding" || path === "/login" || path === "/";
  return (
    <>
      {!bare && (
        <header className="mx-auto hidden w-full max-w-2xl items-center gap-5 px-4 pt-4 text-sm md:flex">
          <Link href="/today" className="han text-2xl font-bold text-jade">学</Link>
          {[...MAIN, ...MORE].map((l) => (
            <Link key={l.href} href={l.href} className={`py-2 ${activePath.startsWith(l.href) ? "font-semibold text-ink" : "text-ink-soft hover:text-ink"}`}>
              {l.label}
            </Link>
          ))}
        </header>
      )}
      {children}
      {!bare && (
        <nav aria-label="Điều hướng chính" className="fixed inset-x-0 bottom-0 z-20 border-t border-grid bg-sheet/95 backdrop-blur md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          {more && (
            <div className="border-b border-grid">
              {MORE.map((l) => (
                <Link key={l.href} href={l.href} className="block px-5 py-3 text-base">
                  {l.label}
                </Link>
              ))}
            </div>
          )}
          <ul className="grid grid-cols-5">
            {MAIN.map((l) => {
              const on = activePath.startsWith(l.href);
              return (
                <li key={l.href}>
                  <Link href={l.href} aria-current={on ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${on ? "font-semibold text-jade" : "text-ink-soft"}`}>
                    <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d={l.icon} />
                    </svg>
                    {l.label}
                  </Link>
                </li>
              );
            })}
            <li>
              <button onClick={() => setMore((m) => !m)} aria-expanded={more} className={`flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] ${more ? "text-jade" : "text-ink-soft"}`}>
                <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="5" cy="12" r="2" />
                  <circle cx="12" cy="12" r="2" />
                  <circle cx="19" cy="12" r="2" />
                </svg>
                Thêm
              </button>
            </li>
          </ul>
        </nav>
      )}
    </>
  );
}
