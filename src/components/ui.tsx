"use client";
import { useEffect, useState, type ReactNode, type ButtonHTMLAttributes } from "react";
import { speak, onVoicesReady, zhVoices, ttsSupported } from "@/client/speech";

export function Button({ variant = "primary", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "quiet" | "danger" }) {
  const styles = {
    primary: "bg-jade text-sheet hover:brightness-110",
    ghost: "border-2 border-jade text-jade hover:bg-jade-soft",
    quiet: "text-ink-soft hover:text-ink underline-offset-4 hover:underline",
    danger: "border-2 border-wrong text-wrong hover:bg-wrong-soft",
  }[variant];
  return (
    <button
      {...p}
      className={`min-h-11 rounded-lg px-4 py-2 font-semibold transition-[filter,background] disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
    />
  );
}

/** Nhãn trung thực: Demo, Giọng tổng hợp, Mẹo nhớ, Chưa xác minh, Bản nháp, Quy tắc của ứng dụng… */
export function Label({ children, tone = "neutral", title }: { children: ReactNode; tone?: "neutral" | "warn" | "info" | "ok"; title?: string }) {
  const t = { neutral: "bg-grid/50 text-ink-soft", warn: "bg-ochre-soft text-ochre", info: "bg-jade-soft text-jade", ok: "bg-jade-soft text-jade" }[tone];
  return (
    <span title={title} className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium ${t}`}>
      {children}
    </span>
  );
}

export function Page({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-28 pt-6">
      <div className="mb-5 flex items-start justify-between gap-3">
        <h1 className="text-2xl font-bold leading-tight">{title}</h1>
        {aside}
      </div>
      {children}
    </main>
  );
}

export function Section({ title, children, note }: { title?: string; children: ReactNode; note?: ReactNode }) {
  return (
    <section className="mb-7">
      {title && <h2 className="mb-1 text-lg font-semibold">{title}</h2>}
      {note && <p className="mb-3 text-sm text-ink-soft">{note}</p>}
      {children}
    </section>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-lg border-l-4 border-wrong bg-wrong-soft p-3 text-sm">
      <p>{message}</p>
      {onRetry && (
        <button className="mt-2 font-semibold text-wrong underline" onClick={onRetry}>
          Thử lại
        </button>
      )}
    </div>
  );
}

export function Loading({ text = "Đang tải…" }: { text?: string }) {
  return <p className="py-8 text-center text-ink-soft">{text}</p>;
}

/** Chữ Hán kèm Pinyin dạng ruby. */
export function Han({ zh, pinyin, show = true, className = "" }: { zh: string; pinyin?: string | null; show?: boolean; className?: string }) {
  if (!show || !pinyin) return <span className={`hanui ${className}`}>{zh}</span>;
  return (
    <ruby className={`hanui ${className}`}>
      {zh}
      <rt>{pinyin}</rt>
    </ruby>
  );
}

export function useTts() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => onVoicesReady(() => setOk(ttsSupported() && zhVoices().length > 0)), []);
  return ok;
}

/** Nút nghe — giọng đọc tổng hợp. Ẩn và giải thích nếu thiết bị không có giọng zh-CN. */
export function Speak({ text, label = "Nghe", rates = true, compact = false }: { text: string; label?: string; rates?: boolean; compact?: boolean }) {
  const ok = useTts();
  const [rate, setRate] = useState(0.85);
  if (ok === null) return null;
  if (!ok)
    return (
      <span className="text-xs text-ochre" title="Cài giọng đọc tiếng Trung (zh-CN) trong cài đặt hệ điều hành để nghe mẫu.">
        Thiết bị chưa có giọng đọc tiếng Trung
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={() => speak(text, rate)}
        aria-label={`${label}: ${text}`}
        className={`inline-flex items-center gap-1 rounded-lg border-2 border-jade font-semibold text-jade hover:bg-jade-soft ${compact ? "min-h-9 px-2 text-sm" : "min-h-11 px-3"}`}
      >
        <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none" />
          <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" />
        </svg>
        {!compact && label}
      </button>
      {rates && !compact && (
        <select aria-label="Tốc độ đọc" value={rate} onChange={(e) => setRate(Number(e.target.value))} className="min-h-11 rounded-lg border border-grid bg-sheet px-1 text-sm">
          <option value={0.55}>0.6×</option>
          <option value={0.7}>0.8×</option>
          <option value={0.85}>1×</option>
        </select>
      )}
    </span>
  );
}

export function SyntheticNote() {
  return <p className="mt-1 text-xs text-ink-soft">Giọng đọc tổng hợp của thiết bị, không phải bản ghi người thật.</p>;
}

export function Choice({
  options,
  onPick,
  disabled,
  correctIndex,
  picked,
  han = false,
}: {
  options: string[];
  onPick: (i: number) => void;
  disabled?: boolean;
  correctIndex?: number | null;
  picked?: number | null;
  han?: boolean;
}) {
  return (
    <div className="grid gap-2">
      {options.map((o, i) => {
        const state = correctIndex == null ? "idle" : i === correctIndex ? "right" : i === picked ? "wrong" : "idle";
        const cls = state === "right" ? "border-jade bg-jade-soft" : state === "wrong" ? "border-wrong bg-wrong-soft" : "border-grid bg-sheet hover:border-jade";
        return (
          <button
            key={i}
            type="button"
            disabled={disabled}
            onClick={() => onPick(i)}
            className={`min-h-12 rounded-lg border-2 px-4 py-2 text-left ${han ? "hanui text-2xl" : "text-base"} ${cls}`}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

export function SelfRate({ onRate, disabled, hinted }: { onRate: (r: "again" | "hard" | "good" | "easy") => void; disabled?: boolean; hinted?: boolean }) {
  const items: { r: "again" | "hard" | "good" | "easy"; label: string; sub: string }[] = [
    { r: "again", label: "Quên", sub: "chưa nhớ ra" },
    { r: "hard", label: "Khó", sub: "nhớ chậm" },
    { r: "good", label: "Được", sub: "nhớ ra" },
    { r: "easy", label: "Dễ", sub: "nhớ ngay" },
  ];
  return (
    <div>
      <p className="mb-2 text-sm text-ink-soft">Bạn nhớ ra đến mức nào?{hinted ? " (Đã dùng gợi ý: tối đa tính là “Khó”.)" : ""}</p>
      <div className="grid grid-cols-4 gap-2">
        {items.map((it) => (
          <button
            key={it.r}
            disabled={disabled}
            onClick={() => onRate(it.r)}
            className={`min-h-14 rounded-lg border-2 px-1 py-1 text-center ${it.r === "again" ? "border-wrong text-wrong" : "border-jade text-jade"} hover:bg-jade-soft`}
          >
            <span className="block font-semibold">{it.label}</span>
            <span className="block text-[11px] text-ink-soft">{it.sub}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Feedback({ ok, children }: { ok: boolean | null; children?: ReactNode }) {
  if (ok === null) return <div className="rounded-lg border-l-4 border-indigo bg-sheet p-3 text-sm">{children}</div>;
  return (
    <div role="status" className={`rounded-lg border-l-4 p-3 text-sm ${ok ? "border-jade bg-jade-soft" : "border-wrong bg-wrong-soft"}`}>
      <p className="font-semibold">{ok ? "Đúng" : "Chưa đúng"}</p>
      {children}
    </div>
  );
}
