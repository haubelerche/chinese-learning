"use client";
import { use } from "react";
import Link from "next/link";
import { useApi } from "@/client/hooks";
import { ErrorBox, Han, Label, Loading, Page, Speak } from "@/components/ui";

export default function WordPage({ params }: { params: Promise<{ word: string }> }) {
  const { word } = use(params);
  const zh = decodeURIComponent(word);
  return <WordContent key={zh} zh={zh} />;
}

function WordContent({ zh }: { zh: string }) {
  const { data, error, loading, reload } = useApi<any>(`words/${encodeURIComponent(zh)}`);
  if (loading && !data) return <Page title={zh}><Loading /></Page>;
  if (error) return <Page title={zh}><ErrorBox message={error} onRetry={reload} /></Page>;
  if (!data) return null;
  const w = data.word;
  return <Page title={w.simplified} aside={<Link href="/hanzi" className="text-sm text-ink-soft underline">Sổ tay</Link>}>
    <div className="rounded-xl border border-grid bg-sheet p-5">
      <p className="hanui break-words text-5xl">{w.simplified}</p>
      <p className="my-3 text-xl text-jade">{w.pinyin}</p>
      {w.traditional && w.traditional !== w.simplified && <p className="mb-2 text-sm text-ink-soft">Phồn thể: <span className="hanui">{w.traditional}</span></p>}
      <ul className="mb-3 space-y-1">{w.meaningsVi.map((vi: string) => <li key={vi}>{vi}</li>)}</ul>
      {w.noteVi && <p className="mb-3 text-sm">{w.noteVi}</p>}
      <Speak text={w.simplified} />
      <div className="mt-3 flex flex-wrap gap-2">{w.topicVi && <Label>{w.topicVi}</Label>}<Label>{data.inCourse ? "Có trong bài nhập môn" : "Từ tra cứu mở rộng"}</Label>{w.contentStatus === "draft" && <Label tone="warn">Nghĩa Việt: bản nháp</Label>}</div>
    </div>
    <section className="mt-6">
      <h2 className="mb-2 font-semibold">Chữ thành phần và luyện viết</h2>
      <p className="mb-3 text-sm text-ink-soft">Chọn từng chữ để xem bộ thủ, cấu tạo và thứ tự nét. Âm đọc của chữ có thể thay đổi khi ghép thành từ.</p>
      <div className="flex flex-wrap gap-3">{data.characters.map((c: any) => c.available ?
        <Link key={c.hanzi} href={`/hanzi/${encodeURIComponent(c.hanzi)}`} aria-label={`Xem chữ ${c.hanzi}`} className="mizige han flex h-20 w-20 items-center justify-center rounded-lg text-4xl hover:border-jade">{c.hanzi}</Link> :
        <span key={c.hanzi} className="hanui text-4xl">{c.hanzi}</span>)}</div>
    </section>
    {data.sentences.length > 0 && <section className="mt-6">
      <h2 className="mb-3 font-semibold">Câu trong bài học</h2>
      <ul className="space-y-4">{data.sentences.map((s: any) => <li key={s.id} className="rounded-lg bg-sheet p-3">
        <Han zh={s.zh} pinyin={s.pinyin} className="text-2xl" /><p className="mt-2 text-sm">{s.vi}</p><Speak text={s.zh} compact />
      </li>)}</ul>
    </section>}
    <p className="mt-6 text-sm text-ink-soft">Tra cứu và luyện viết tự do không thay đổi điểm hoặc lịch ôn của bạn.</p>
    {data.source && <section className="mt-6 border-t border-grid pt-3 text-xs text-ink-soft">
      <p>Nguồn chữ và âm đọc: {data.source.url ? <a href={data.source.url} target="_blank" rel="noreferrer" className="underline">{data.source.title}</a> : data.source.title}. {data.source.license}.</p>
      {w.sourceId === "cc-cedict" && <p className="mt-1">© CC-CEDICT contributors. Đã chọn mục từ, chuyển cách ghi Pinyin và biên soạn nghĩa Việt. Phần dữ liệu phái sinh áp dụng <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</p>}
    </section>}
  </Page>;
}
