"use client";
import { useState } from "react";
import { Button, ErrorBox } from "@/components/ui";

export default function Login() {
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="mb-2 text-2xl font-bold">Nhập mã truy cập</h1>
      <p className="mb-4 text-sm text-ink-soft">Mã được đặt trong biến APP_PASSCODE trên máy chạy ứng dụng.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ passcode: code }) });
          if (r.ok) window.location.href = "/";
          else setErr("Sai mã truy cập.");
        }}
      >
        <input type="password" value={code} onChange={(e) => setCode(e.target.value)} className="mb-3 min-h-12 w-full rounded-lg border-2 border-grid bg-sheet px-3" autoFocus />
        <Button type="submit" className="w-full">Vào ứng dụng</Button>
      </form>
      {err && <div className="mt-3"><ErrorBox message={err} /></div>}
    </main>
  );
}
