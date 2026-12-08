"use client";
/** Chạy bài học theo chu trình 8 bước; lưu vị trí sau mỗi bước để tải lại vẫn tiếp tục đúng chỗ. */
import { useEffect, useState } from "react";
import { api } from "@/client/api";
import { useApi } from "@/client/hooks";
import { Button, ErrorBox, Han, Label, Loading, Speak, SyntheticNote } from "./ui";
import { ExercisePlayer } from "./ExercisePlayer";
import { StrokeAnimation } from "./HanziWriterBox";
import { formatDecomposition } from "@/lib/ids-format";

const PHASE_VI: Record<string, string> = {
  see_hear: "Nghe và nhìn", understand: "Hiểu chữ", discriminate: "Phân biệt chữ gần giống", recall_sound_meaning: "Nhớ lại âm và nghĩa",
  recall_form: "Nghe để nhận ra từ", write: "Viết", use: "Dùng trong câu", exit_check: "Kiểm tra cuối bài",
};

export function LessonRunner({ lessonId, sessionId, onFinished, micAvailable }: { lessonId: string; sessionId?: string; onFinished?: () => void; micAvailable?: boolean }) {
  const { data, error, loading, reload } = useApi<any>(`lessons/${encodeURIComponent(lessonId)}`);
  const [idx, setIdx] = useState<number | null>(null);
  const [summary, setSummary] = useState<any>(null);
  const [completing, setCompleting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (data && idx === null) setIdx(data.lesson.status === "completed" ? 0 : Math.min(data.lesson.stepIndex, data.steps.length));
  }, [data, idx]);

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (idx === null) return <Loading />;
  const steps = data.steps as any[];
  const total = steps.length;

  async function goto(n: number) {
    setIdx(n);
    window.scrollTo({ top: 0 });
    api(`lessons/${encodeURIComponent(lessonId)}/step`, { method: "POST", json: { stepIndex: n } }).catch(() => {});
  }

  async function complete() {
    setCompleting(true);
    setErr(null);
    try {
      const r = await api(`lessons/${encodeURIComponent(lessonId)}/complete`, { method: "POST" });
      const s = await api(`lessons/${encodeURIComponent(lessonId)}/summary`);
      setSummary({ ...s, ...r });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setCompleting(false);
    }
  }

  if (summary) return <LessonSummary s={summary} onNext={onFinished} />;

  if (idx >= total)
    return (
      <div>
        <h2 className="mb-2 text-xl font-semibold">Bạn đã đi hết các bước của bài</h2>
        <p className="mb-4 text-ink-soft">Hoàn thành bài để đưa các từ và chữ vào lịch ôn. Lần ôn đầu tiên là từ ngày mai.</p>
        {err && <ErrorBox message={err} />}
        <div className="flex gap-2">
          <Button onClick={complete} disabled={completing}>{completing ? "Đang lưu…" : "Hoàn thành bài"}</Button>
          <Button variant="quiet" onClick={() => goto(total - 1)}>Quay lại</Button>
        </div>
      </div>
    );

  const step = steps[idx];
  const phase = step.kind === "exercise" ? PHASE_VI[step.phase] : step.kind === "info" ? "Hướng dẫn" : step.kind === "grammar" ? "Ngữ pháp qua ví dụ" : step.kind === "char" ? "Hiểu chữ" : "Từ mới";
  return (
    <div>
      <div className="mb-4">
        <div className="mb-1 flex justify-between text-xs text-ink-soft">
          <span>{phase}</span>
          <span>{idx + 1}/{total}</span>
        </div>
        <div className="h-1.5 rounded bg-grid" aria-hidden>
          <div className="h-1.5 rounded bg-jade" style={{ width: `${(100 * idx) / total}%` }} />
        </div>
      </div>

      {step.kind === "info" && <InfoStep step={step} />}
      {step.kind === "word" && <WordStep w={step.word} />}
      {step.kind === "char" && <CharStep c={step.char} />}
      {step.kind === "grammar" && <GrammarStep g={step.grammar} />}
      {step.kind === "exercise" && (
        <ExercisePlayer
          key={step.key}
          ex={step.exercise}
          ctx={{ lessonId, lessonStepIndex: idx, sessionId, showPinyin: data.lesson.day <= 6, micAvailable }}
          onComplete={() => goto(idx + 1)}
        />
      )}

      {step.kind !== "exercise" && (
        <div className="mt-6 flex gap-2">
          {idx > 0 && <Button variant="quiet" onClick={() => goto(idx - 1)}>Trước</Button>}
          <Button onClick={() => goto(idx + 1)} autoFocus>Tiếp</Button>
        </div>
      )}
    </div>
  );
}

function InfoStep({ step }: { step: any }) {
  return (
    <div>
      <h2 className="mb-3 text-xl font-semibold">{step.titleVi}</h2>
      <div className="space-y-2">{step.bodyVi.map((b: string, i: number) => <p key={i}>{b}</p>)}</div>
      {step.examples?.length > 0 && (
        <>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {step.examples.map((e: any, i: number) => (
              <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-sheet p-2">
                <span>
                  <span className="text-lg font-semibold">{e.pinyin}</span> <span className="hanui text-ink-soft">{e.hanzi}</span>
                  {e.vi && <span className="block text-sm text-ink-soft">{e.vi}</span>}
                </span>
                <Speak text={e.hanzi} compact />
              </li>
            ))}
          </ul>
          <SyntheticNote />
        </>
      )}
    </div>
  );
}

function WordStep({ w }: { w: any }) {
  return (
    <div>
      <p className="mb-2 text-sm text-ink-soft">Từ mới — nghe trước, rồi nhìn chữ.</p>
      <div className="mizige mx-auto mb-4 flex min-h-48 w-full max-w-xs items-center justify-center rounded-md px-4 py-6">
        <ruby className="han text-7xl">
          {w.simplified}
          <rt>{w.pinyin}</rt>
        </ruby>
      </div>
      <div className="mb-3 flex justify-center"><Speak text={w.simplified} /></div>
      <p className="text-center text-xl font-semibold">{w.meaningsVi.join("; ")}</p>
      {w.spokenAs && <p className="mt-1 text-center text-sm">Khi nói đọc là: <b>{w.spokenAs}</b></p>}
      {w.noteVi && <p className="mt-2 text-center text-sm text-ink-soft">{w.noteVi}</p>}
    </div>
  );
}

export function CharStep({ c }: { c: any }) {
  const f = c.facts;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start gap-5">
        <StrokeAnimation hanzi={c.hanzi} size={200} />
        <div className="min-w-40 flex-1">
          <p className="text-2xl font-semibold">{c.meaningsVi.join("; ")}</p>
          {c.readings.map((r: any) => (
            <p key={r.pinyin} className="mt-1">
              <b>{r.pinyin}</b> trong <span className="hanui">{r.words.join("、")}</span>
            </p>
          ))}
          {f?.hanViet && (
            <p className="mt-2 text-sm">
              Âm đọc tiếng Việt: <b>{f.hanViet}</b>{f.hanVietVia ? ` (của chữ phồn thể ${f.hanVietVia})` : ""}{" "}
              <Label title="Trường kVietnamese của Unihan — có thể là âm Nôm, không phải lúc nào cũng là âm Hán Việt thông dụng.">Unihan, tham khảo</Label>
            </p>
          )}
          {f?.strokeCount && <p className="mt-1 text-sm text-ink-soft">{f.strokeCount} nét</p>}
        </div>
      </div>
      <dl className="space-y-3 text-sm">
        <div>
          <dt className="font-semibold">Bộ thủ tra cứu</dt>
          <dd>{f?.radical ? <span className="hanui text-xl">{f.radical}</span> : "Chưa có dữ liệu"} <span className="text-ink-soft">— bộ dùng để tra từ điển</span></dd>
        </div>
        <div>
          <dt className="font-semibold">Thành phần cấu tạo</dt>
          <dd>
            {formatDecomposition(f?.decomposition) ? <><span className="hanui text-xl">{formatDecomposition(f.decomposition)!.parts}</span>{formatDecomposition(f.decomposition)!.layoutVi && <span className="text-ink-soft"> (bố cục {formatDecomposition(f.decomposition)!.layoutVi})</span>}</> : "Chưa có dữ liệu"}
            {f?.etymology?.type === "pictophonetic" && (f.etymology.semantic || f.etymology.phonetic) && (
              <span className="block">
                {f.etymology.semantic && <>Phần chỉ nghĩa: <span className="hanui">{f.etymology.semantic}</span>. </>}
                {f.etymology.phonetic && <>Phần gợi âm: <span className="hanui">{f.etymology.phonetic}</span>.</>}
              </span>
            )}
            <span className="block text-xs text-ink-soft">Nguồn: Make Me a Hanzi (dữ liệu tiếng Anh, chưa rà soát từng mục).</span>
          </dd>
        </div>
        {c.confusables?.length > 0 && (
          <div>
            <dt className="font-semibold">Dễ nhầm với</dt>
            <dd className="space-y-1">
              {c.confusables.map((x: any) => (
                <p key={x.hanzi}><span className="han mr-2 text-3xl">{x.hanzi}</span>{x.differenceVi}</p>
              ))}
            </dd>
          </div>
        )}
        {c.mnemonics?.length > 0 && (
          <div>
            <dt className="font-semibold">Mẹo nhớ <Label tone="warn">Mẹo nhớ, không phải nguồn gốc chữ</Label></dt>
            <dd>{c.mnemonics.map((m: any, i: number) => <p key={i}>{m.textVi}</p>)}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function GrammarStep({ g }: { g: any }) {
  return (
    <div>
      <h2 className="mb-1 text-xl font-semibold">{g.titleVi}</h2>
      <p className="hanui mb-3 text-2xl text-jade">{g.pattern}</p>
      <p className="mb-4">{g.explanationVi}</p>
      <ul className="space-y-3">
        {g.examples.map((s: any) => (
          <li key={s.id} className="rounded-lg bg-sheet p-3">
            <div className="flex items-start justify-between gap-2">
              <span className="text-2xl"><Han zh={s.zh} pinyin={s.pinyin} className="text-2xl" /></span>
              <Speak text={s.zh} compact />
            </div>
            <p className="text-sm text-ink-soft">{s.vi}</p>
          </li>
        ))}
      </ul>
      {g.commonMistakesVi?.length > 0 && (
        <div className="mt-4">
          <p className="font-semibold">Lỗi hay gặp</p>
          <ul className="list-disc pl-5 text-sm">{g.commonMistakesVi.map((m: string, i: number) => <li key={i}>{m}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

function LessonSummary({ s, onNext }: { s: any; onNext?: () => void }) {
  return (
    <div>
      <h2 className="mb-3 text-2xl font-bold">Xong bài!</h2>
      <p className="mb-4">Kiểm tra cuối bài: {s.exitCheck.correct}/{s.exitCheck.total} đúng{s.exitCheck.answered < s.exitCheck.total ? ` (đã làm ${s.exitCheck.answered})` : ""}.</p>
      <div className="mb-4">
        <p className="font-semibold">Đã học</p>
        <p className="hanui text-2xl">{s.learned.words.map((w: any) => w.simplified).join("、") || "—"}</p>
        {s.learned.grammar.length > 0 && <p className="text-sm">Ngữ pháp: {s.learned.grammar.map((g: any) => g.titleVi).join("; ")}</p>}
      </div>
      {s.weakItems.length > 0 && <p className="mb-2 text-sm">Còn yếu: {s.weakItems.length} mục — sẽ được ưu tiên khi ôn.</p>}
      <p className="mb-4 text-sm text-ink-soft">
        {s.cardsCreated > 0 ? `Đã tạo ${s.cardsCreated} thẻ ôn; lần ôn đầu tiên từ ngày mai.` : "Các thẻ ôn của bài này đã có sẵn."} {s.backlogNoteVi}
      </p>
      {onNext ? <Button onClick={onNext}>Tiếp tục buổi học</Button> : <Button onClick={() => (window.location.href = "/today")}>Về Hôm nay</Button>}
    </div>
  );
}
