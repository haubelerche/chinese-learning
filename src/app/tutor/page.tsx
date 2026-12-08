"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "@/client/api";
import { useApi } from "@/client/hooks";
import { Button, ErrorBox, Han, Label, Page, Speak } from "@/components/ui";

type Turn = { role: "user" | "assistant"; content: string; r?: any };

const STARTERS = ["Khi nào dùng 不 và khi nào dùng 没?", "Vì sao 你好 đọc là ní hǎo?", "Cho mình thêm 3 câu ví dụ với 是", "Mình hay nhầm thanh 2 và thanh 3, luyện thế nào?"];

export default function Tutor() {
  const st = useApi<any>("ai/status");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, boolean>>({});

  async function ask(question: string) {
    setBusy(true);
    setErr(null);
    const history = turns.map((t) => ({ role: t.role, content: t.role === "assistant" ? t.r?.data?.replyVi ?? t.content : t.content }));
    setTurns((t) => [...t, { role: "user", content: question }]);
    setQ("");
    try {
      const r = await api("ai/tutor", { method: "POST", json: { question, history } });
      if (!r.ok) setErr(r.messageVi);
      else setTurns((t) => [...t, { role: "assistant", content: r.data.replyVi, r }]);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const s = st.data?.llm;
  return (
    <Page title="Gia sư AI">
      <div className="mb-4 rounded-lg bg-sheet p-3 text-sm">
        {s ? (
          <>
            <p>
              Trạng thái: <b>{s.demo ? "DEMO (không phải AI)" : s.status === "ready" ? "sẵn sàng" : s.status === "busy" ? "đang xử lý" : "chưa chạy"}</b>
              {s.model && <> · model {s.model}</>}{s.gpu && <> · {s.gpu}</>}
            </p>
            <p className="text-ink-soft">{s.detail} · Đã dùng {st.data.budget.used}/{st.data.budget.limit} lượt hôm nay.</p>
          </>
        ) : (
          <p>Đang kiểm tra gia sư…</p>
        )}
        <p className="mt-1 text-xs text-ink-soft">Gia sư chạy trên máy bạn, đọc hồ sơ học tập (bài hiện tại, từ đã biết, lỗi gần đây) để trả lời vừa sức. Gia sư không chấm điểm và không thay đổi tiến trình.</p>
      </div>

      <div className="space-y-4">
        {turns.map((t, i) =>
          t.role === "user" ? (
            <p key={i} className="ml-8 rounded-lg bg-jade-soft p-3">{t.content}</p>
          ) : (
            <div key={i} className="rounded-lg border-2 border-grid bg-sheet p-3">
              <div className="mb-1 flex flex-wrap gap-1">
                {t.r.demo && <Label tone="warn">DEMO — không phải AI</Label>}
                {t.r.validation === "unverified" && <Label tone="warn" title={t.r.warningsVi.join("; ")}>Chưa kiểm chứng</Label>}
                {t.r.data.offTopic && <Label>Ngoài bài học</Label>}
              </div>
              <p className="whitespace-pre-line">{t.r.data.replyVi}</p>
              {t.r.data.examples.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {t.r.data.examples.map((e: any, k: number) => (
                    <li key={k} className="flex items-start justify-between gap-2">
                      <span>
                        <Han zh={e.zh} pinyin={e.pinyin} className="text-xl" />
                        <span className="block text-sm text-ink-soft">{e.vi}{e.unknown?.length ? ` · có chữ chưa học: ${e.unknown.join(" ")}` : ""}</span>
                      </span>
                      <Speak text={e.zh} compact />
                    </li>
                  ))}
                </ul>
              )}
              {t.r.data.newWords.length > 0 && <p className="mt-2 text-sm">Từ mới: {t.r.data.newWords.map((w: any) => `${w.zh} (${w.pinyin}) ${w.vi}`).join("; ")}</p>}
              {t.r.data.practice && (
                <div className="mt-3 rounded-lg bg-ochre-soft p-2 text-sm">
                  <p><b>Thử luyện:</b> {t.r.data.practice.promptVi}</p>
                  {answers[i] ? (
                    <p className="hanui mt-1 text-lg">{t.r.data.practice.answerZh} <span className="font-sans text-sm">{t.r.data.practice.pinyin}</span></p>
                  ) : (
                    <button className="mt-1 underline" onClick={() => setAnswers((a) => ({ ...a, [i]: true }))}>Tự nghĩ trước, rồi xem đáp án</button>
                  )}
                </div>
              )}
              <p className="mt-2 text-xs text-ink-soft">Pinyin do ứng dụng tra từ điển (pinyin-pro), không phải do AI viết.</p>
            </div>
          ),
        )}
        {busy && <p className="text-ink-soft">Gia sư đang trả lời…</p>}
        {err && <ErrorBox message={err} />}
      </div>

      {turns.length === 0 && (
        <div className="mb-3 mt-2 flex flex-wrap gap-2">
          {STARTERS.map((x) => (
            <button key={x} onClick={() => ask(x)} disabled={busy} className="min-h-10 rounded-lg border border-grid bg-sheet px-3 text-left text-sm">{x}</button>
          ))}
        </div>
      )}
      <form className="sticky bottom-16 mt-4 flex gap-2 bg-paper py-2 md:bottom-0" onSubmit={(e) => { e.preventDefault(); if (q.trim()) ask(q.trim()); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Hỏi về bài học, ngữ pháp, cách đọc…" className="min-h-12 flex-1 rounded-lg border-2 border-grid bg-sheet px-3" />
        <Button type="submit" disabled={busy || !q.trim()}>Hỏi</Button>
      </form>
      <p className="mt-2 text-sm"><Link href="/today" className="underline">Quay lại bài học</Link></p>
    </Page>
  );
}
