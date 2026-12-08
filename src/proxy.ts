/** Mã truy cập: khi APP_PASSCODE được đặt, mọi trang/API cần cookie hợp lệ (app lộ ra LAN). */
import { NextResponse, type NextRequest } from "next/server";

async function digest(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`cl:${s}`));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function proxy(req: NextRequest) {
  const code = process.env.APP_PASSCODE ?? "";
  if (!code) return NextResponse.next();
  const { pathname } = req.nextUrl;
  const expected = await digest(code);

  if (pathname === "/api/auth/login" && req.method === "POST") {
    const form = await req.json().catch(() => ({}));
    if (form.passcode !== code) return NextResponse.json({ error: "Sai mã truy cập" }, { status: 401 });
    const res = NextResponse.json({ ok: true });
    res.cookies.set("cl_auth", expected, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 90, secure: req.nextUrl.protocol === "https:" });
    return res;
  }
  if (pathname === "/login") return NextResponse.next();
  if (req.cookies.get("cl_auth")?.value === expected) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Cần mã truy cập" }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icon.svg).*)"],
};
