"use client";
import { useState } from "react";
import { api } from "@/client/api";
import { useApi, useStudyHeartbeat } from "@/client/hooks";
import { Button, ErrorBox, Loading, Page, Section, Speak } from "@/components/ui";
import { ExercisePlayer } from "@/components/ExercisePlayer";

export default function ReadWrite() {
  useStudyHeartbeat(null);
  const { data, error, loading, reload } = useApi<any>("reading");
  const [passage, setPassage] = useState<any>(null);
  const [writing, setWriting] = useState(false);
  if (loading && !data) return <Page title="Đọc và viết"><Loading /></Page>;
  if (error) return <Page title="Đọc và viết"><ErrorBox message={error} onRetry={reload} /></Page>;
  if (passage) return <Page title="Bài đọc"><Reader p={passage} onExit={() => { setPassage(null); reload(); }} /></Page>;
  if (writing) return <Page title="Luyện viết"><WritingRun onExit={() => setWriting(false)} /></Page>;
  const lookups = data.stats.lookup ?? 0;
  const reads = data.stats.read_sentence ?? 0;
  return (
    <Page title="Đọc và viết">
      <Section title="Bài đọc" note="Các câu trong bài đã học. Bấm vào một từ để xem nghĩa, Pinyin và thêm vào ôn tập.">
        {!data.passages.length && <p className="text-ink-soft">Chưa có bài đọc: hãy bắt đầu bài học đầu tiên.</p>}
        <ul className="space-y-2">
          {data.passages.map((p: any) => (
            <li key={p.id}>
              <button onClick={() => setPassage(p)} className="w-full rounded-lg bg-sheet p-3 text-left hover:outline hover:outline-2 hover:outline-jade">
                {p.titleVi} <span className="block text-sm text-ink-soft">{p.sentences.length} câu · {p.level}</span>
              </button>
            </li>
          ))}
        </ul>
        {reads > 0 && <p className="mt-3 text-sm text-ink-soft">Tỷ lệ cần trợ giúp: {lookups} lần tra từ / {reads} câu đã đọc.</p>}
      </Section>
      <Section title="Luyện viết" note="Sắp xếp câu, tự viết câu, viết chữ từ trí nhớ. Gia sư AI có thể nhận xét câu bạn viết.">
        <Button onClick={() => setWriting(true)}>Bắt đầu luyện viết</Button>
      </Section>
    </Page>
  );
}

function Reader({ p, onExit }: { p: any; onExit: () => void }) {
  const [pinyin, setPinyin] = useState(p.level === "Pinyin hỗ trợ");
  const [sel, setSel] = useState<any>(null);
  const [showVi, setShowVi] = useState<Record<string, boolean>>({});
  const [added, setAdded] = useState<Record<string, string>>({});
  const log = (kind: string, itemId?: string) => api("reading/event", { method: "POST", json: { passageId: p.id, kind, itemId } }).catch(() => {});
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="font-semibold">{p.titleVi}</p>
        <button className="text-sm underline" onClick={() => { setPinyin((v) => !v); if (!pinyin) log("pinyin_on"); }}>{pinyin ? "Ẩn" : "Hiện"} Pinyin</button>
      </div>
      <ol className="space-y-4">
        {p.sentences.map((s: any) => (
          <li key={s.id} className="rounded-lg bg-sheet p-3">
            <p className="leading-loose">
              {s.tokens.map((t: any, i: number) =>
                t.isWord && t.itemId ? (
                  <button key={i} onClick={() => { setSel(t); log("lookup", t.itemId); }} className="hanui rounded px-0.5 text-2xl hover:bg-jade-soft focus:bg-jade-soft">
                    {pinyin ? <ruby>{t.text}<rt>{t.pinyin}</rt></ruby> : t.text}
                  </button>
                ) : (
                  <span key={i} className="hanui text-2xl">{t.text}</span>
                ),
              )}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-sm">
              <Speak text={s.tokens.map((t: any) => t.text).join("")} compact />
              <button className="underline" onClick={() => { setShowVi((v) => ({ ...v, [s.id]: !v[s.id] })); log("read_sentence"); }}>{showVi[s.id] ? "Ẩn" : "Xem"} nghĩa</button>
            </div>
            {showVi[s.id] && <p className="mt-1 text-sm text-ink-soft">{s.vi}</p>}
          </li>
        ))}
      </ol>
      {sel && (
        <div role="dialog" aria-label="Thông tin từ" className="fixed inset-x-0 bottom-16 z-30 mx-auto max-w-2xl px-4 md:bottom-4">
          <div className="rounded-lg border-2 border-jade bg-sheet p-4 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="hanui text-3xl">{sel.text} <span className="font-sans text-lg">{sel.pinyin}</span></p>
                <p>{sel.meaningVi}</p>
              </div>
              <button aria-label="Đóng" className="min-h-10 px-2 text-xl" onClick={() => setSel(null)}>×</button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Speak text={sel.text} compact />
              <Button variant="ghost" disabled={!!added[sel.itemId]} onClick={async () => {
                const r = await api("cards/add", { method: "POST", json: { itemId: sel.itemId } });
                setAdded((a) => ({ ...a, [sel.itemId]: r.created ? "Đã thêm vào ôn tập." : "Từ này đã có trong ôn tập." }));
              }}>Thêm vào ôn tập</Button>
              {sel.itemId?.startsWith("char:") && <a className="inline-flex min-h-11 items-center underline" href={`/hanzi/${encodeURIComponent(sel.text)}`}>Mở trong sổ tay</a>}
            </div>
            {added[sel.itemId] && <p className="mt-1 text-sm text-jade">{added[sel.itemId]}</p>}
          </div>
        </div>
      )}
      <Button className="mt-6" variant="ghost" onClick={onExit}>Xong</Button>
    </div>
  );
}

function WritingRun({ onExit }: { onExit: () => void }) {
  const { data, error, loading } = useApi<any>("practice?macro=writing&count=6");
  const [i, setI] = useState(0);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox message={error} />;
  const list = data.exercises;
  if (!list.length) return <div><p className="mb-3">Chưa có bài luyện viết: hãy hoàn thành ít nhất một bài học.</p><Button variant="ghost" onClick={onExit}>Quay lại</Button></div>;
  if (i >= list.length) return <div><p className="mb-3 text-lg font-semibold">Xong {list.length} bài.</p><Button onClick={onExit}>Quay lại</Button></div>;
  return (
    <div>
      <p className="mb-2 text-xs text-ink-soft">Bài {i + 1}/{list.length}</p>
      <ExercisePlayer key={list[i].id} ex={list[i]} ctx={{ showPinyin: true }} onComplete={() => setI(i + 1)} />
      <button className="mt-6 text-sm text-ink-soft underline" onClick={onExit}>Dừng</button>
    </div>
  );
}
