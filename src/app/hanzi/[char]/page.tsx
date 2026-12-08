"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/client/api";
import { useApi } from "@/client/hooks";
import { Button, ErrorBox, Han, Label, Loading, Page, Speak } from "@/components/ui";
import { CharStep } from "@/components/LessonRunner";
import { formatDecomposition } from "@/lib/ids-format";
import { HanziWriterBox, StrokeAnimation } from "@/components/HanziWriterBox";

const STATUS_VI: Record<string, string> = { unseen: "chưa gặp", introduced: "mới gặp", learning: "đang học", reviewing: "đang ôn", stable: "nhớ tốt" };
const SKILLS: [string, string][] = [["recognition", "Nhận diện mặt chữ"], ["writing", "Viết từ trí nhớ"]];
const WSKILLS: [string, string][] = [["meaning", "Nghĩa"], ["reading", "Cách đọc"], ["listening", "Nghe"], ["usage", "Dùng trong câu"]];

export default function CharPage({ params }: { params: Promise<{ char: string }> }) {
  const { char } = use(params);
  const hanzi = decodeURIComponent(char);
  return <CharContent key={hanzi} hanzi={hanzi} />;
}

function CharContent({ hanzi }: { hanzi: string }) {
  const { data, error, loading, reload } = useApi<any>(`hanzi/${encodeURIComponent(hanzi)}`);
  const [practice, setPractice] = useState(false);
  if (loading && !data) return <Page title={hanzi}><Loading /></Page>;
  if (error) return <Page title={hanzi}><ErrorBox message={error} /></Page>;
  if (data.kind === "reference")
    return (
      <Page title={hanzi} aside={<Link href="/hanzi" className="text-sm text-ink-soft underline">Sổ tay</Link>}>
        <p className="mb-3 text-ink-soft">{data.noteVi}</p>
        <p className="han text-8xl">{hanzi}</p>
        <p className="mt-2">Bộ thủ: <span className="hanui">{data.facts.radical ?? "—"}</span> · Cấu tạo: <span className="hanui">{formatDecomposition(data.facts.decomposition)?.parts ?? "—"}</span> · {data.facts.mandarin}</p>
        <p className="mt-2 text-sm">Số nét: {data.facts.strokeCount ?? "Chưa có"} · Âm Việt từ Unihan: {data.facts.hanViet ?? "Chưa có"}</p>
        <p className="mt-1 text-xs text-ink-soft">Âm Việt trong Unihan có thể gồm âm Nôm. Nghĩa và cách đọc trong từ được ghi bên dưới.</p>
        {data.facts.hasStrokeData && <section className="mt-6">
          <h2 className="mb-3 font-semibold">Thứ tự nét và luyện viết</h2>
          <StrokeAnimation hanzi={hanzi} />
          <div className="mt-4">{practice ? <HanziWriterBox key={hanzi} hanzi={hanzi} onResult={() => setPractice(false)} /> : <Button variant="ghost" onClick={() => setPractice(true)}>Mở ô luyện viết</Button>}</div>
        </section>}
        <RelatedWords words={data.words} />
        <p className="mt-6 text-xs text-ink-soft">Dữ kiện chữ: Unihan, Make Me a Hanzi; nét: hanzi-writer-data. <Link href="/settings#sources" className="underline">Nguồn và giấy phép</Link>.</p>
      </Page>
    );
  const c = data.char;
  return (
    <Page title={`${c.hanzi} — ${c.meaningsVi[0]}`} aside={<Link href="/hanzi" className="text-sm text-ink-soft underline">Sổ tay</Link>}>
      <CharStep c={c} />

      <section className="mt-6">
        <h2 className="mb-2 font-semibold">Năng lực của bạn với chữ này</h2>
        <ul className="grid grid-cols-2 gap-2 text-sm">
          {SKILLS.map(([k, l]) => (
            <li key={k} className="rounded-lg bg-sheet p-2">{l}: <b>{STATUS_VI[data.mastery[k] ?? "unseen"]}</b></li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-ink-soft">Mỗi năng lực được tính riêng từ bài làm. Nhận diện tốt không tự động tính là viết được.</p>
      </section>

      <section className="mt-6">
        <h2 className="mb-2 font-semibold">Từ có chữ {c.hanzi}</h2>
        <ul className="space-y-2">
          {data.words.map((w: any) => (
            <li key={w.id} className="flex items-center justify-between gap-2 rounded-lg bg-sheet p-2">
              <span>
                <Han zh={w.simplified} pinyin={w.pinyin} className="text-2xl" /> <span className="ml-2">{w.meaningsVi[0]}</span>
                <span className="block text-xs text-ink-soft">{WSKILLS.map(([k, l]) => `${l}: ${STATUS_VI[w.mastery[k] ?? "unseen"]}`).join(" · ")}</span>
              </span>
              <Speak text={w.simplified} compact />
            </li>
          ))}
        </ul>
      </section>

      {data.sentences.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 font-semibold">Câu ví dụ</h2>
          <ul className="space-y-2">
            {data.sentences.map((s: any) => (
              <li key={s.id} className="rounded-lg bg-sheet p-2">
                <div className="flex justify-between gap-2"><Han zh={s.zh} pinyin={s.pinyin} className="text-xl" /><Speak text={s.zh} compact /></div>
                <p className="text-sm text-ink-soft">{s.vi}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <MnemonicEditor hanzi={c.hanzi} initial={data.userMnemonic} onSaved={reload} />
      <RelatedWords words={data.referenceWords} />

      {data.mistakes.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 font-semibold">Lỗi đã gặp</h2>
          <ul className="text-sm">{data.mistakes.map((m: any, i: number) => <li key={i}>{m.detail_vi} ({m.status === "resolved" ? "đã khắc phục" : `${m.occurrences} lần`})</li>)}</ul>
        </section>
      )}

      <section className="mt-6">
        <h2 className="mb-2 font-semibold">Luyện viết</h2>
        {!practice ? (
          <Button variant="ghost" onClick={() => setPractice(true)}>Mở ô luyện viết</Button>
        ) : (
          <HanziWriterBox hanzi={c.hanzi} onResult={() => setPractice(false)} />
        )}
        <p className="mt-1 text-xs text-ink-soft">Luyện ở đây không được ghi điểm; muốn tính vào tiến trình hãy làm thẻ ôn “Viết từ trí nhớ”.</p>
      </section>
    </Page>
  );
}

function RelatedWords({ words }: { words: any[] }) {
  if (!words?.length) return null;
  return <section className="mt-6">
    <h2 className="mb-3 font-semibold">Từ trong kho tra cứu</h2>
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">{words.map(w => <li key={w.id}>
      <Link href={`/words/${encodeURIComponent(w.simplified)}`} className="block rounded-lg border border-grid bg-sheet p-3 hover:border-jade">
        <span className="hanui text-2xl">{w.simplified}</span> <span className="text-sm text-jade">{w.pinyin}</span>
        <span className="mt-1 block text-sm">{w.meaningsVi.join("; ")}</span>
      </Link>
    </li>)}</ul>
  </section>;
}

function MnemonicEditor({ hanzi, initial, onSaved }: { hanzi: string; initial: any; onSaved: () => void }) {
  const [text, setText] = useState(initial?.textVi ?? "");
  const [author, setAuthor] = useState<"user" | "ai">(initial?.author ?? "user");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setText(initial?.textVi ?? ""), [initial]);
  async function suggest() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api("ai/mnemonic", { method: "POST", json: { hanzi } });
      if (r.ok) {
        setText(r.data.textVi);
        setAuthor("ai");
        if (r.demo) setMsg("DEMO — đây không phải AI.");
        else if (r.validation === "unverified") setMsg(r.warningsVi.join("; "));
      } else setMsg(r.messageVi);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mt-6">
      <h2 className="mb-1 font-semibold">Mẹo nhớ của bạn <Label tone="warn">Mẹo nhớ, không phải nguồn gốc chữ</Label></h2>
      <textarea value={text} onChange={(e) => { setText(e.target.value); setAuthor("user"); }} rows={2} maxLength={300} className="w-full rounded-lg border-2 border-grid bg-sheet p-2" placeholder="Tự viết một liên tưởng giúp bạn nhớ chữ này…" />
      {author === "ai" && text && <p className="text-xs text-ochre">Mẹo nhớ do AI tạo — hãy sửa cho hợp với bạn.</p>}
      {msg && <p className="text-xs text-ochre">{msg}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button onClick={async () => { await api(`hanzi/${encodeURIComponent(hanzi)}/mnemonic`, { method: "PUT", json: { textVi: text, author } }); onSaved(); setMsg("Đã lưu."); }}>Lưu mẹo nhớ</Button>
        <Button variant="ghost" onClick={suggest} disabled={busy}>{busy ? "Đang nghĩ…" : "Nhờ gia sư AI gợi ý"}</Button>
      </div>
    </section>
  );
}
