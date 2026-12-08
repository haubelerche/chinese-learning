"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "@/client/api";
import { useApi, useStudyHeartbeat } from "@/client/hooks";
import { Button, ErrorBox, Han, Label, Loading, Page, Section, Speak, SyntheticNote } from "@/components/ui";
import { ExercisePlayer } from "@/components/ExercisePlayer";

export default function ListenSpeak() {
  useStudyHeartbeat(null);
  const [mode, setMode] = useState<null | "listening" | "speaking">(null);
  const prof = useApi<any>("profile");
  const ai = useApi<any>("ai/status");
  return (
    <Page title="Nghe và nói">
      {!mode && (
        <>
          <Section title="Luyện nghe" note="Nghe trước, nhìn chữ sau. Dùng nội dung từ các bài bạn đã hoàn thành.">
            <Button onClick={() => setMode("listening")}>Bắt đầu luyện nghe</Button>
          </Section>
          <Section title="Luyện nói: nghe mẫu và nhại" note="Nghe câu mẫu, đọc to theo, thu âm để tự nghe lại.">
            <Button onClick={() => setMode("speaking")}>Bắt đầu luyện nói</Button>
            <p className="mt-2 text-xs text-ink-soft">
              {ai.data?.pronunciation?.noteVi} Bạn có thể từ chối micro — phần nghe mẫu vẫn dùng được.
            </p>
          </Section>
          <Dialogue />
          <SyntheticNote />
        </>
      )}
      {mode && <PracticeRun macro={mode} mic={prof.data?.profile?.micAvailable} onExit={() => setMode(null)} />}
    </Page>
  );
}

function PracticeRun({ macro, mic, onExit }: { macro: string; mic?: boolean; onExit: () => void }) {
  const { data, error, loading } = useApi<any>(`practice?macro=${macro}&count=8`);
  const [i, setI] = useState(0);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox message={error} />;
  const list = data.exercises;
  if (!list.length) return <div><p className="mb-3">Chưa có bài luyện: hãy hoàn thành ít nhất một bài học trước.</p><Button variant="ghost" onClick={onExit}>Quay lại</Button></div>;
  if (i >= list.length) return <div><p className="mb-3 text-lg font-semibold">Xong {list.length} bài.</p><Button onClick={onExit}>Quay lại</Button></div>;
  return (
    <div>
      <p className="mb-2 text-xs text-ink-soft">Bài {i + 1}/{list.length}</p>
      <ExercisePlayer key={list[i].id} ex={list[i]} ctx={{ showPinyin: true, micAvailable: mic }} onComplete={() => setI(i + 1)} />
      <button className="mt-6 text-sm text-ink-soft underline" onClick={onExit}>Dừng</button>
    </div>
  );
}

function Dialogue() {
  const { data } = useApi<any>("ai/scenarios");
  const [sc, setSc] = useState<string | null>(null);
  const [turns, setTurns] = useState<{ role: "user" | "assistant"; content: string; extra?: any }[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function send(userText: string) {
    setBusy(true);
    setErr(null);
    try {
      const history = turns.map((t) => ({ role: t.role, content: t.content }));
      const r = await api("ai/dialogue", { method: "POST", json: { scenario: sc, history, userText } });
      if (!r.ok) return setErr(r.messageVi);
      setTurns((t) => [...t, ...(userText ? [{ role: "user" as const, content: userText }] : []), { role: "assistant" as const, content: r.data.replyZh, extra: r }]);
      setText("");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Hội thoại theo tình huống (gia sư AI)" note="Gõ câu trả lời bằng bộ gõ Pinyin. Gia sư nhận xét nội dung và ngữ pháp; phát âm không được chấm.">
      {!sc ? (
        <ul className="grid gap-2">
          {data?.scenarios?.map((s: any) => (
            <li key={s.key}>
              <button disabled={!s.unlocked} onClick={() => { setSc(s.key); setTurns([]); }} className="w-full rounded-lg border-2 border-grid bg-sheet p-3 text-left disabled:opacity-50">
                <b>{s.titleVi}</b>
                <span className="block text-sm text-ink-soft">{s.unlocked ? s.setupVi : `Mở sau khi hoàn thành bài ngày ${s.minLesson}`}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div>
          <div className="mb-3 space-y-3">
            {turns.map((t, i) =>
              t.role === "assistant" ? (
                <div key={i} className="rounded-lg bg-sheet p-3">
                  <div className="flex items-start justify-between gap-2">
                    <Han zh={t.content} pinyin={t.extra?.data?.replyPinyin} className="text-2xl" />
                    <Speak text={t.content} compact />
                  </div>
                  <p className="text-sm text-ink-soft">{t.extra?.data?.replyVi}</p>
                  {t.extra?.data?.feedbackVi && <p className="mt-1 text-sm text-ochre">Nhận xét câu của bạn: {t.extra.data.feedbackVi}</p>}
                  <p className="mt-1 flex gap-1">
                    {t.extra?.demo && <Label tone="warn">DEMO — không phải AI</Label>}
                    {t.extra?.validation === "unverified" && <Label tone="warn" title={t.extra.warningsVi?.join("; ")}>Chưa kiểm chứng</Label>}
                  </p>
                </div>
              ) : (
                <p key={i} className="hanui ml-8 rounded-lg bg-jade-soft p-3 text-xl">{t.content}</p>
              ),
            )}
          </div>
          {err && <ErrorBox message={err} />}
          {turns.length === 0 ? (
            <Button onClick={() => send("")} disabled={busy}>{busy ? "Gia sư đang nghĩ…" : "Bắt đầu hội thoại"}</Button>
          ) : (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(text); }}>
              <input lang="zh-CN" value={text} onChange={(e) => setText(e.target.value)} className="hanui min-h-12 flex-1 rounded-lg border-2 border-grid bg-sheet px-3 text-lg" placeholder="Trả lời bằng tiếng Trung…" />
              <Button type="submit" disabled={busy || !text.trim()}>{busy ? "…" : "Gửi"}</Button>
            </form>
          )}
          <button className="mt-3 text-sm text-ink-soft underline" onClick={() => setSc(null)}>Chọn tình huống khác</button>
          <p className="mt-2 text-xs text-ink-soft">Hội thoại không thay đổi điểm hay lịch ôn. <Link className="underline" href="/settings">Trạng thái AI</Link></p>
        </div>
      )}
    </Section>
  );
}
