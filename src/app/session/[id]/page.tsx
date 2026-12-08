"use client";
/** Chạy buổi học theo từng phần; vị trí lưu ở server nên tải lại trang tiếp tục đúng chỗ. */
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/client/api";
import { useApi, useStudyHeartbeat } from "@/client/hooks";
import { Button, ErrorBox, Loading } from "@/components/ui";
import { CardPlayer, type CardView } from "@/components/CardPlayer";
import { ExercisePlayer } from "@/components/ExercisePlayer";
import { LessonRunner } from "@/components/LessonRunner";

const MACRO_VI: Record<string, string> = { listening: "nghe", speaking: "nói", reading: "đọc", writing: "viết" };

export default function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: s, error, loading, reload } = useApi<any>(`sessions/${id}`);
  const prof = useApi<any>("profile");
  useStudyHeartbeat(id);

  if (loading && !s) return <main className="mx-auto max-w-2xl px-4 py-6"><Loading /></main>;
  if (error) return <main className="mx-auto max-w-2xl px-4 py-6"><ErrorBox message={error} onRetry={reload} /></main>;
  const bi = s.cursor.blockIndex;
  const block = s.blocks[bi];
  const skip = async () => {
    await api(`sessions/${id}/skip`, { method: "POST", json: { fromBlockIndex: bi } });
    reload();
  };

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-28 pt-4">
      <div className="mb-4 flex items-center justify-between text-sm">
        <span className="text-ink-soft">
          {block ? `Phần ${bi + 1}/${s.blocks.length}: ${block.kind === "review" ? "ôn tập" : block.kind === "lesson" ? "bài mới" : `luyện ${MACRO_VI[block.macro]}`}` : "Tổng kết"}
        </span>
        <Link href="/today" className="text-ink-soft underline">Tạm dừng</Link>
      </div>
      {!block && <Summary id={id} />}
      {block?.kind === "review" && <ReviewBlock key={bi} sessionId={id} blockIndex={bi} cardIds={block.cardIds} startAt={s.cursor.itemIndex} onDone={reload} onSkip={skip} />}
      {block?.kind === "lesson" && <LessonRunner key={bi} lessonId={block.lessonId} sessionId={id} micAvailable={prof.data?.profile?.micAvailable} onFinished={skip} />}
      {block?.kind === "practice" && <PracticeBlock key={bi} sessionId={id} blockIndex={bi} exercises={block.exercises} startAt={s.cursor.itemIndex} onDone={reload} onSkip={skip} micAvailable={prof.data?.profile?.micAvailable} />}
      {block && block.kind !== "lesson" && (
        <button className="mt-8 text-sm text-ink-soft underline" onClick={skip}>Bỏ qua phần còn lại, sang phần tiếp</button>
      )}
      {block?.kind === "lesson" && (
        <button className="mt-8 text-sm text-ink-soft underline" onClick={skip}>Dừng bài ở đây (lưu vị trí), sang phần tiếp</button>
      )}
    </main>
  );
}

function ReviewBlock({ sessionId, blockIndex, cardIds, startAt, onDone, onSkip }: { sessionId: string; blockIndex: number; cardIds: string[]; startAt: number; onDone: () => void; onSkip: () => void }) {
  const [cards, setCards] = useState<CardView[] | null>(null);
  const [i, setI] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    void startAt; // thẻ đã ôn không còn đến hạn nên tự rời hàng đợi
    const ids = cardIds;
    if (!ids.length) return setCards([]);
    api(`review/queue?cardIds=${encodeURIComponent(ids.join(","))}&limit=${ids.length}`).then((r) => setCards(r.cards)).catch((e) => setErr(e.message));
  }, [cardIds, startAt]);
  if (err) return <ErrorBox message={err} />;
  if (!cards) return <Loading />;
  if (i >= cards.length)
    return (
      <div>
        <p className="mb-3 text-lg font-semibold">Xong phần ôn tập.</p>
        <Button onClick={onSkip}>Sang phần tiếp</Button>
      </div>
    );
  const c = cards[i];
  return (
    <div>
      <p className="mb-2 text-xs text-ink-soft">Thẻ {i + 1}/{cards.length}</p>
      <CardPlayer key={c.cardId} card={c} sessionId={sessionId} sessionPos={{ blockIndex, itemIndex: cardIds.indexOf(c.cardId) }} onDone={() => (i + 1 >= cards.length ? onDone() : setI(i + 1))} />
    </div>
  );
}

function PracticeBlock({ sessionId, blockIndex, exercises, startAt, onDone, onSkip, micAvailable }: { sessionId: string; blockIndex: number; exercises: any[]; startAt: number; onDone: () => void; onSkip: () => void; micAvailable?: boolean }) {
  const [i, setI] = useState(startAt);
  if (i >= exercises.length)
    return (
      <div>
        <p className="mb-3 text-lg font-semibold">Xong phần luyện tập.</p>
        <Button onClick={onSkip}>Sang phần tiếp</Button>
      </div>
    );
  const ex = exercises[i];
  return (
    <div>
      <p className="mb-2 text-xs text-ink-soft">Bài {i + 1}/{exercises.length}</p>
      <ExercisePlayer key={ex.id + i} ex={ex} ctx={{ sessionId, sessionPos: { blockIndex, itemIndex: i }, showPinyin: true, micAvailable }} onComplete={() => (i + 1 >= exercises.length ? onDone() : setI(i + 1))} />
    </div>
  );
}

function Summary({ id }: { id: string }) {
  const { data, error } = useApi<any>(`sessions/${id}/summary`);
  const [checked, setChecked] = useState(false);
  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading />;
  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Xong buổi học</h1>
      <p className="mb-5 text-ink-soft">
        {data.session.activeMinutes} phút học có tương tác · {data.attempts.correct}/{data.attempts.graded} câu đúng
      </p>
      <section className="mb-5">
        <h2 className="font-semibold">Đã học</h2>
        <p>{data.learned.length ? data.learned.map((l: any) => l.titleVi).join("; ") : `Ôn và luyện ${data.itemsPracticed} mục.`}</p>
      </section>
      <section className="mb-5">
        <h2 className="font-semibold">Còn yếu</h2>
        {data.weak.length ? (
          <ul className="hanui">{data.weak.slice(0, 8).map((w: any) => <li key={w.id}>{w.label}</li>)}</ul>
        ) : (
          <p className="text-ink-soft">Không có mục nào sai trong buổi này.</p>
        )}
      </section>
      {data.mistakes.length > 0 && (
        <section className="mb-5">
          <h2 className="font-semibold">Lỗi cần ôn</h2>
          <ul className="text-sm">{data.mistakes.map((m: any, i: number) => <li key={i}>{m.detailVi}{m.occurrences > 1 ? ` (lặp ${m.occurrences} lần)` : ""}</li>)}</ul>
        </section>
      )}
      <section className="mb-5">
        <h2 className="font-semibold">Bước tiếp theo</h2>
        <p>
          Ngày mai: khoảng {data.next.dueTomorrow} thẻ đến hạn{data.next.nextLesson ? `, bài “${data.next.nextLesson.titleVi}”` : ""}.
        </p>
      </section>
      {data.quickCheck && !checked && (
        <section className="mb-6 rounded-lg border-2 border-grid p-3">
          <h2 className="mb-2 font-semibold">Câu kiểm tra nhanh</h2>
          <ExercisePlayer ex={data.quickCheck.exercise} ctx={{}} onComplete={() => setChecked(true)} />
        </section>
      )}
      <Link href="/today" className="inline-block rounded-lg bg-jade px-4 py-3 font-semibold text-sheet">Về Hôm nay</Link>
    </div>
  );
}
