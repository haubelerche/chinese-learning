"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/client/api";
import { useApi } from "@/client/hooks";
import { Button, ErrorBox, Loading, Page, Label } from "@/components/ui";

const KIND_VI: Record<string, string> = { review: "Ôn tập đến hạn", lesson: "Bài mới", practice: "Luyện tập" };
const MACRO_VI: Record<string, string> = { listening: "Nghe", speaking: "Nói", reading: "Đọc", writing: "Viết" };

export default function Today() {
  const router = useRouter();
  const [minutes, setMinutes] = useState<number | null>(null);
  const { data, error, loading, reload } = useApi<any>(minutes ? `today?minutes=${minutes}` : "today", [minutes]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (error?.includes("onboarding")) router.replace("/onboarding");
  }, [error, router]);

  if (loading && !data) return <Page title="Hôm nay"><Loading /></Page>;
  if (error) return <Page title="Hôm nay"><ErrorBox message={error} onRetry={reload} /></Page>;
  const plan = data.plan;
  const session = data.session;
  const chosen = minutes ?? plan.defaultMinutes;

  async function start() {
    setBusy(true);
    setErr(null);
    try {
      const s = session ?? (await api("sessions", { method: "POST", json: { minutes: chosen } }));
      router.push(`/session/${s.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Page title="Hôm nay">
      <p className="mb-1 text-sm text-ink-soft">{new Date(`${plan.today}T12:00:00`).toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "long" })}</p>
      <p className="mb-5 text-xl font-semibold leading-snug">{plan.headlineVi}</p>

      {!session && (
        <div className="mb-6">
          <p className="mb-2 text-sm font-medium">Hôm nay bạn có bao nhiêu thời gian?</p>
          <div className="flex flex-wrap gap-2" role="radiogroup">
            {[15, 30, 60, 90].map((m) => (
              <button key={m} role="radio" aria-checked={chosen === m} onClick={() => setMinutes(m)} className={`min-h-11 rounded-lg border-2 px-4 font-semibold ${chosen === m ? "border-jade bg-jade text-sheet" : "border-grid bg-sheet"}`}>
                {m} phút
              </button>
            ))}
          </div>
          {plan.isRestDay && <p className="mt-2 text-sm text-ink-soft">Theo kế hoạch hôm nay là ngày nghỉ. Học thêm vẫn được ghi nhận.</p>}
        </div>
      )}

      <ol className="mb-6 space-y-3">
        {(session ? session.blocks : plan.blocks).map((b: any, i: number) => {
          const current = session && session.cursor.blockIndex === i;
          const doneBlock = session && session.cursor.blockIndex > i;
          return (
            <li key={i} className={`border-l-4 pl-3 ${current ? "border-jade" : doneBlock ? "border-grid opacity-60" : "border-grid"}`}>
              <p className="flex items-baseline justify-between gap-2">
                <span className="font-semibold">
                  {KIND_VI[b.kind]}{b.macro ? `: ${MACRO_VI[b.macro]}` : ""}
                  {doneBlock && <span className="ml-2 text-sm font-normal text-jade">xong</span>}
                </span>
                <span className="shrink-0 text-sm text-ink-soft">{b.plannedMinutes} phút</span>
              </p>
              <p className="text-sm text-ink-soft">{b.reasonVi}</p>
            </li>
          );
        })}
        {!(session ? session.blocks : plan.blocks).length && <li className="text-ink-soft">Không có thẻ đến hạn và chưa có bài mới. Bạn có thể luyện thêm ở mục Nghe và nói hoặc Đọc và viết.</li>}
      </ol>

      {plan.notesVi.length > 0 && (
        <div className="mb-6 space-y-2">
          {plan.notesVi.map((n: string, i: number) => (
            <p key={i} className="rounded-lg bg-ochre-soft p-3 text-sm text-ochre">{n}</p>
          ))}
          {plan.backlog.level !== "normal" && <Label tone="warn">Quy tắc của ứng dụng: ngưỡng tồn đọng 1.5× và 3× thời gian ôn</Label>}
        </div>
      )}

      {err && <div className="mb-3"><ErrorBox message={err} /></div>}
      {(session ? session.blocks : plan.blocks).length > 0 && (
        <Button className="w-full text-lg" onClick={start} disabled={busy}>
          {session ? (session.status === "completed" ? "Xem tổng kết buổi học" : "Tiếp tục buổi học") : `Bắt đầu ${chosen} phút`}
        </Button>
      )}
      <p className="mt-4 text-center text-sm text-ink-soft">
        Hoặc tự chọn: <Link className="underline" href="/review">ôn tập</Link> · <Link className="underline" href="/roadmap">chọn bài</Link>
      </p>
    </Page>
  );
}
