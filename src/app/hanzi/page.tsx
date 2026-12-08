"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useApi } from "@/client/hooks";
import { Button, ErrorBox, Label, Loading, Page } from "@/components/ui";
import { notebookMatches } from "@/lib/notebook-search";
import type { notebookList } from "@/server/services/hanzi";

type NotebookData = ReturnType<typeof notebookList>;
const PAGE_SIZE = 24;

export default function Notebook() {
  const { data, error, loading, reload } = useApi<NotebookData>("notebook");
  const [qs, setQ] = useState("");
  const [tab, setTab] = useState<"words" | "characters">("words");
  const [filter, setFilter] = useState("all");
  const [topic, setTopic] = useState("");
  const [page, setPage] = useState(1);
  const filtered = useMemo(() => {
    const eligible = (x: { inCourse: boolean; encountered: boolean }) => filter === "all" || (filter === "course" ? x.inCourse : x.encountered);
    return {
      words: (data?.words ?? []).filter(w => eligible(w) && (!topic || w.topicId === topic) && notebookMatches(qs, [w.simplified, w.traditional, w.pinyin, ...w.meaningsVi])),
      characters: (data?.characters ?? []).filter(c => eligible(c) && notebookMatches(qs, [c.hanzi, c.pinyin, c.meaningVi, c.hanViet, c.exampleVi])),
    };
  }, [data, qs, filter, topic]);
  if (loading && !data) return <Page title="Sổ tay Hán tự"><Loading /></Page>;
  if (error) return <Page title="Sổ tay Hán tự"><ErrorBox message={error} onRetry={reload} /></Page>;
  if (!data) return null;
  const count = filtered[tab].length;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const current = Math.min(page, pages);
  const start = (current - 1) * PAGE_SIZE;
  return (
    <Page title="Sổ tay Hán tự">
      <p className="mb-4 text-sm text-ink-soft">{data.words.length.toLocaleString("vi-VN")} từ · {data.characters.length} chữ · {data.topics.length} chủ đề. Tra cứu tự do, mở từng chữ để xem nét và luyện viết.</p>
      <div className="mb-4 flex gap-2" role="group" aria-label="Loại mục tra cứu">
        <Button variant={tab === "words" ? "primary" : "ghost"} aria-pressed={tab === "words"} onClick={() => { setTab("words"); setPage(1); }}>Từ vựng</Button>
        <Button variant={tab === "characters" ? "primary" : "ghost"} aria-pressed={tab === "characters"} onClick={() => { setTab("characters"); setPage(1); }}>Chữ Hán</Button>
      </div>
      <input value={qs} onChange={e => { setQ(e.target.value); setPage(1); }} placeholder="Chữ Hán, Pinyin hoặc nghĩa Việt…" className="mb-3 min-h-12 w-full rounded-lg border-2 border-grid bg-sheet px-3" aria-label="Tìm trong sổ tay" />
      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {tab === "words" && <label className="text-sm">Chủ đề
          <select aria-label="Chủ đề" value={topic} onChange={e => { setTopic(e.target.value); setPage(1); }} className="mt-1 min-h-11 w-full rounded-lg border-2 border-grid bg-sheet px-2">
            <option value="">Tất cả chủ đề</option>
            {data.topics.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>}
        <label className="text-sm">Phạm vi
          <select aria-label="Phạm vi" value={filter} onChange={e => { setFilter(e.target.value); setPage(1); }} className="mt-1 min-h-11 w-full rounded-lg border-2 border-grid bg-sheet px-2">
            <option value="all">Toàn bộ kho tra cứu</option>
            <option value="course">Có trong 14 bài nhập môn</option>
            <option value="encountered">Đã gặp trong tiến trình học</option>
          </select>
        </label>
      </div>
      <p className="mb-4 text-sm text-ink-soft" role="status">{count} kết quả{count > 0 ? ` · ${start + 1}–${Math.min(start + PAGE_SIZE, count)}` : ""}</p>
      {!count && <p className="rounded-lg bg-sheet p-4">Không tìm thấy mục phù hợp. Thử đổi từ khóa hoặc bộ lọc.</p>}
      {tab === "words" ? <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {filtered.words.slice(start, start + PAGE_SIZE).map(w => <li key={w.id}>
          <Link href={`/words/${encodeURIComponent(w.simplified)}`} className="block h-full rounded-lg border border-grid bg-sheet p-4 hover:border-jade">
            <span className="hanui block text-3xl">{w.simplified}</span>
            <span className="mt-1 block text-jade">{w.pinyin}</span>
            <span className="mt-1 block text-sm">{w.meaningsVi.join("; ")}</span>
            <span className="mt-2 flex flex-wrap gap-1"><Label>{w.topicVi}</Label>{w.encountered && <Label tone="ok">Đã gặp</Label>}</span>
          </Link>
        </li>)}
      </ul> : <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {filtered.characters.slice(start, start + PAGE_SIZE).map(c => <li key={c.id}>
          <Link href={`/hanzi/${encodeURIComponent(c.hanzi)}`} className="block rounded-lg p-1 hover:bg-sheet">
            <span className="mizige flex aspect-square items-center justify-center rounded-md"><span className="han text-5xl">{c.hanzi}</span></span>
            <span className="mt-1 block text-center text-sm">{c.pinyin}</span>
            <span className="block text-center text-xs text-ink-soft break-words">{c.meaningVi || c.exampleVi || c.hanViet}</span>
            {c.encountered && <span className="block text-center text-xs text-jade">Đã gặp</span>}
          </Link>
        </li>)}
      </ul>}
      {pages > 1 && <nav aria-label="Phân trang sổ tay" className="mt-5 flex items-center justify-between gap-2 text-sm">
        <Button variant="ghost" disabled={current === 1} onClick={() => setPage(current - 1)}>Trước</Button>
        <span>Trang {current}/{pages}</span>
        <Button variant="ghost" disabled={current === pages} onClick={() => setPage(current + 1)}>Sau</Button>
      </nav>}
      <p className="mt-6 text-xs text-ink-soft">Nghĩa tiếng Việt đang ở bản nháp biên soạn. Tra cứu và luyện viết tự do không tự tính là đã học, không tạo thẻ ôn. <Link href="/settings#sources" className="underline">Nguồn dữ liệu</Link>.</p>
    </Page>
  );
}
