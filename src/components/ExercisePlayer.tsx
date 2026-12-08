"use client";
/** Trình chạy mọi dạng bài tập. Nộp bài idempotent; hiển thị đáp án sau khi nộp. */
import { useMemo, useRef, useState } from "react";
import { submitAttempt, newSubmissionId, api } from "@/client/api";
import { Button, Choice, Feedback, Han, Speak, SyntheticNote, Label, SelfRate, useTts } from "./ui";
import { HanziWriterBox, type WritingResult } from "./HanziWriterBox";
import { Recorder } from "./Recorder";
import { WritingFeedbackView } from "./WritingFeedback";
import { pinyin as pinyinPro } from "pinyin-pro";

export interface PublicExercise {
  id: string;
  type: string;
  targetSkill: string | null;
  macroSkill: string;
  itemIds: string[];
  pool: string;
  prompt: Record<string, any>;
  options?: string[];
  hints: { level: number; textVi: string }[];
  lessonId: string | null;
}

export interface ExerciseContext {
  lessonId?: string;
  lessonStepIndex?: number;
  sessionId?: string;
  sessionPos?: { blockIndex: number; itemIndex: number };
  showPinyin?: boolean;
  micAvailable?: boolean;
}

// Gợi ý AI mặc định tắt (docs/DECISIONS.md D-012); bật bằng NEXT_PUBLIC_AI_HINTS=on cùng AI_HINTS=on.
const AI_HINT_TYPES = process.env.NEXT_PUBLIC_AI_HINTS === "on" ? ["cloze", "translate_choose", "sentence_order", "reading_comprehension", "word_meaning"] : [];
const TONE_SHAPES: Record<number, string> = { 1: "M4 6 H28", 2: "M4 22 L28 6", 3: "M4 12 L14 24 L28 8", 4: "M4 6 L28 24" };

export function ExercisePlayer({ ex, ctx, onComplete }: { ex: PublicExercise; ctx: ExerciseContext; onComplete: (r: any) => void }) {
  const subId = useRef(newSubmissionId());
  const started = useRef(Date.now());
  const [hints, setHints] = useState(0);
  const [aiHint, setAiHint] = useState<string | null>(null);
  const [aiHintLoading, setAiHintLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [showVi, setShowVi] = useState(false);
  const [pinyinOn, setPinyinOn] = useState(ctx.showPinyin ?? true);
  const p = ex.prompt;
  const tts = useTts();
  const needsAudio = ex.type === "tone_identify" || ex.type === "word_listening";

  async function send(response: Record<string, unknown>, extra: { answerRevealed?: boolean } = {}) {
    setBusy(true);
    setErr(null);
    try {
      const r = await submitAttempt({
        clientSubmissionId: subId.current,
        kind: "exercise",
        exerciseId: ex.id,
        lessonId: ctx.lessonId,
        lessonStepIndex: ctx.lessonStepIndex,
        sessionId: ctx.sessionId,
        sessionPos: ctx.sessionPos,
        response,
        durationMs: Date.now() - started.current,
        hintsUsed: hints + (aiHint ? 1 : 0),
        answerRevealed: !!extra.answerRevealed,
        clientCreatedAt: new Date().toISOString(),
      });
      setResult(r);
      return r;
    } catch (e) {
      setErr(`Chưa lưu được bài làm (${(e as Error).message}). Bấm lại để gửi lại — bài sẽ không bị tính hai lần.`);
    } finally {
      setBusy(false);
    }
  }

  async function askAiHint() {
    setAiHintLoading(true);
    try {
      const r = await api("ai/hint", { method: "POST", json: { exerciseId: ex.id, level: hints + 1 } });
      setAiHint(r.ok ? r.data.hintVi : r.messageVi);
    } catch (e) {
      setAiHint((e as Error).message);
    } finally {
      setAiHintLoading(false);
    }
  }

  const answered = !!result;
  const mc = (i: number) => {
    setPicked(i);
    send({ choiceIndex: i });
  };
  const correctIndex = answered ? (result.correctAnswer?.index ?? null) : null;
  const tiles = useMemo(() => (ex.type === "sentence_order" ? (p.tiles as string[]) : []), [ex.type, p.tiles]);

  const hintBar = !answered && ex.hints?.length + 1 > 0 && ex.type !== "stroke" && ex.type !== "shadowing" && ex.type !== "free_sentence" && (
    <div className="mt-4 space-y-2">
      {ex.hints.slice(0, hints).map((h) => (
        <p key={h.level} className="rounded-lg bg-ochre-soft p-2 text-sm text-ochre">Gợi ý {h.level}: {h.textVi}</p>
      ))}
      {aiHint && (
        <p className="rounded-lg bg-ochre-soft p-2 text-sm text-ochre">
          <Label tone="warn">Gợi ý từ gia sư AI</Label> {aiHint}
        </p>
      )}
      <div className="flex flex-wrap gap-3 text-sm">
        {hints < ex.hints.length && (
          <button className="min-h-10 font-semibold text-ochre underline-offset-4 hover:underline" onClick={() => setHints((h) => h + 1)}>
            Gợi ý {hints > 0 ? "thêm" : ""} (tính là có trợ giúp)
          </button>
        )}
        {hints >= ex.hints.length && !aiHint && AI_HINT_TYPES.includes(ex.type) && (
          <button disabled={aiHintLoading} className="min-h-10 font-semibold text-ochre underline-offset-4 hover:underline" onClick={askAiHint}>
            {aiHintLoading ? "Đang hỏi gia sư…" : "Hỏi gia sư AI một gợi ý"}
          </button>
        )}
        {ex.options && (
          <button className="min-h-10 text-ink-soft underline-offset-4 hover:underline" onClick={() => send({}, { answerRevealed: true })}>
            Không biết — xem đáp án
          </button>
        )}
      </div>
    </div>
  );

  const after = answered && (
    <div className="mt-4 space-y-3">
      {result.isCorrect !== null ? (
        <Feedback ok={result.isCorrect}>
          <AnswerDetail ex={ex} result={result} />
          {result.mistakes?.map((m: any, i: number) => (
            <p key={i} className="mt-1">{m.detailVi}</p>
          ))}
        </Feedback>
      ) : ex.type !== "free_sentence" ? (
        <Feedback ok={null}>Đã ghi nhận.</Feedback>
      ) : null}
      {result.duplicate && <p className="text-xs text-ink-soft">Bài này đã được lưu trước đó — không tính thêm lần nữa.</p>}
      {ex.type !== "free_sentence" && (
        <Button onClick={() => onComplete(result)} autoFocus>
          Tiếp tục
        </Button>
      )}
    </div>
  );

  if (needsAudio && tts === false && !answered)
    return (
      <div className="rounded-lg bg-ochre-soft p-3 text-sm text-ochre">
        <p className="mb-2 font-semibold">Bài nghe này cần giọng đọc tiếng Trung, nhưng thiết bị chưa có.</p>
        <p className="mb-3">Bài được bỏ qua và không tính điểm. Cài giọng zh-CN theo hướng dẫn ở Cài đặt để làm bài nghe.</p>
        <Button variant="ghost" onClick={() => onComplete({ skipped: true })}>Bỏ qua bài nghe này</Button>
      </div>
    );

  return (
    <div>
      {ex.pool === "assessment" && <p className="mb-2"><Label tone="info">Bài đánh giá: câu bạn chưa gặp</Label></p>}
      {ex.type === "tone_identify" && (
        <div>
          <p className="mb-3">Nghe và chọn thanh điệu của âm <b className="text-xl">{p.syllable}</b>.</p>
          <Speak text={p.audioText} />
          <SyntheticNote />
          <div className="mt-4 grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((t) => {
              const st = answered ? (t === result.correctAnswer.tone ? "border-jade bg-jade-soft" : t === picked ? "border-wrong bg-wrong-soft" : "border-grid") : "border-grid hover:border-jade";
              return (
                <button key={t} disabled={answered || busy} onClick={() => { setPicked(t); send({ tone: t }); }} className={`flex min-h-16 flex-col items-center justify-center rounded-lg border-2 bg-sheet ${st}`} aria-label={`Thanh ${t}`}>
                  <svg width="32" height="28" viewBox="0 0 32 28" aria-hidden>
                    <path d={TONE_SHAPES[t]} stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="text-sm font-semibold">Thanh {t}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {ex.type === "pinyin_choose" && (
        <div>
          <p className="mb-2">{p.promptVi}</p>
          <p className="han mb-3 text-6xl">{p.hanzi}</p>
          <Speak text={p.audioText} />
          <div className="mt-4"><Choice options={ex.options!} onPick={mc} disabled={answered || busy} correctIndex={correctIndex} picked={picked} /></div>
        </div>
      )}

      {ex.type === "word_meaning" && (
        <div>
          <p className="mb-2 text-sm text-ink-soft">Từ này nghĩa là gì?</p>
          <p className="hanui mb-4 text-6xl">{p.hanzi}</p>
          <Choice options={ex.options!} onPick={mc} disabled={answered || busy} correctIndex={correctIndex} picked={picked} />
          {answered && <div className="mt-3"><Speak text={p.hanzi} compact /></div>}
        </div>
      )}

      {ex.type === "word_reading" && (
        <div>
          <p className="mb-2 text-sm text-ink-soft">Từ này đọc thế nào? Nhớ lại trước khi chọn.</p>
          <p className="hanui mb-4 text-6xl">{p.hanzi}</p>
          <Choice options={ex.options!} onPick={mc} disabled={answered || busy} correctIndex={correctIndex} picked={picked} />
          {answered && <div className="mt-3"><Speak text={p.hanzi} compact /></div>}
        </div>
      )}

      {ex.type === "word_listening" && (
        <div>
          <p className="mb-3">Nghe và chọn từ bạn nghe được.</p>
          <Speak text={p.audioText} />
          <SyntheticNote />
          <div className="mt-4"><Choice options={ex.options!} onPick={mc} disabled={answered || busy} correctIndex={correctIndex} picked={picked} han /></div>
        </div>
      )}

      {ex.type === "char_recognition" && (
        <div>
          <p className="mb-1">Chọn đúng chữ có nghĩa <b>“{p.meaningVi}”</b> ({p.pinyin}).</p>
          {p.contextWord && <p className="mb-3 text-sm text-ink-soft">Trong từ: <span className="hanui text-lg">{p.contextWord}</span></p>}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ex.options!.map((o, i) => {
              const st = correctIndex == null ? "border-grid hover:border-jade" : i === correctIndex ? "border-jade bg-jade-soft" : i === picked ? "border-wrong bg-wrong-soft" : "border-grid";
              return (
                <button key={i} disabled={answered || busy} onClick={() => mc(i)} className={`han aspect-square rounded-lg border-2 bg-sheet text-6xl ${st}`}>
                  {o}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {ex.type === "stroke" && !answered && (
        <HanziWriterBox
          hanzi={p.hanzi}
          prompt={<p className="mb-3">Luyện viết <span className="hanui text-2xl">{p.hanzi}</span> — {p.meaningVi} ({p.pinyin})</p>}
          onResult={(r: WritingResult) => {
            setHints(r.hintsUsed);
            send({ writingMode: r.mode, strokeMistakes: r.strokeMistakes, selfRating: r.selfRating });
          }}
        />
      )}

      {ex.type === "cloze" && (
        <div>
          <p className="mb-3 text-sm text-ink-soft">Chọn từ điền vào chỗ trống.</p>
          <p className="hanui mb-2 text-3xl leading-relaxed">
            {p.before}
            <span className="mx-1 inline-block min-w-12 border-b-2 border-jade text-center">{answered ? result.correctAnswer.text : " "}</span>
            {p.after}
          </p>
          <button className="mb-3 text-sm text-ink-soft underline" onClick={() => setShowVi((v) => !v)}>{showVi ? "Ẩn" : "Xem"} nghĩa câu</button>
          {showVi && <p className="mb-3 text-sm">{p.vi}</p>}
          <Choice options={ex.options!} onPick={mc} disabled={answered || busy} correctIndex={correctIndex} picked={picked} han />
          {answered && <div className="mt-3"><Speak text={result.correctAnswer.sentence} compact /> <span className="text-sm text-ink-soft">{result.correctAnswer.pinyin}</span></div>}
        </div>
      )}

      {ex.type === "sentence_order" && (
        <div>
          <p className="mb-1">Sắp xếp thành câu: <b>{p.vi}</b></p>
          <div className="hanui my-3 min-h-14 rounded-lg border-2 border-dashed border-grid bg-sheet p-2 text-2xl">{order.join(" ") || <span className="text-base text-ink-soft">Bấm các ô bên dưới theo thứ tự</span>}</div>
          {!answered && (
            <>
              <div className="flex flex-wrap gap-2">
                {tiles.map((t, i) => {
                  const used = order.filter((x) => x === t).length >= tiles.slice(0, i + 1).filter((x) => x === t).length;
                  return (
                    <button key={i} disabled={used} onClick={() => setOrder((o) => [...o, t])} className="hanui min-h-12 rounded-lg border-2 border-jade bg-sheet px-3 text-2xl disabled:opacity-30">
                      {t}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex gap-2">
                <Button variant="quiet" onClick={() => setOrder([])}>Làm lại</Button>
                <Button disabled={order.length !== tiles.length || busy} onClick={() => send({ order })}>Kiểm tra</Button>
              </div>
            </>
          )}
          {answered && <div className="mt-2"><Speak text={result.correctAnswer.sentence} compact /> <span className="text-sm text-ink-soft">{result.correctAnswer.pinyin}</span></div>}
        </div>
      )}

      {ex.type === "translate_choose" && (
        <div>
          <p className="mb-3">Chọn câu tiếng Trung đúng: <b>{p.promptVi}</b></p>
          <Choice options={ex.options!} onPick={mc} disabled={answered || busy} correctIndex={correctIndex} picked={picked} han />
          {answered && <div className="mt-3"><Speak text={result.correctAnswer.text} compact /></div>}
        </div>
      )}

      {ex.type === "reading_comprehension" && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm text-ink-soft">Đọc đoạn văn rồi trả lời.</p>
            <button className="text-sm text-ink-soft underline" onClick={() => setPinyinOn((v) => !v)}>{pinyinOn ? "Ẩn" : "Hiện"} Pinyin</button>
          </div>
          <div className="mb-4 rounded-lg bg-sheet p-3">
            {(p.passage as string[]).map((s, i) => (
              <p key={i} className="hanui text-2xl leading-loose">
                <Han zh={s} pinyin={pinyinOn ? pinyinOf(s) : null} />
              </p>
            ))}
          </div>
          <p className="mb-2 font-semibold">{p.questionVi}</p>
          <Choice options={ex.options!} onPick={mc} disabled={answered || busy} correctIndex={correctIndex} picked={picked} />
        </div>
      )}

      {ex.type === "shadowing" && (
        <div>
          <p className="mb-2">Nghe mẫu rồi đọc to theo (nhại). Lặp lại 2–3 lần.</p>
          <p className="mb-1 text-3xl"><Han zh={p.zh} pinyin={pinyinOn ? p.pinyin : null} className="text-3xl" /></p>
          <p className="mb-3 text-sm text-ink-soft">{p.vi}</p>
          {p.tipVi && <p className="mb-3 text-sm">Mẹo phát âm: {p.tipVi}</p>}
          <div className="mb-3 flex flex-wrap gap-3">
            <Speak text={p.zh} />
            <button className="text-sm text-ink-soft underline" onClick={() => setPinyinOn((v) => !v)}>{pinyinOn ? "Ẩn" : "Hiện"} Pinyin</button>
          </div>
          <SyntheticNote />
          {ctx.micAvailable !== false && (
            <div className="my-3">
              <Recorder exerciseId={ex.id} />
            </div>
          )}
          <p className="mb-3 text-xs text-ink-soft">Ứng dụng chưa có dịch vụ chấm phát âm chuyên dụng — hãy tự nghe lại bản thu và so với mẫu.</p>
          {!answered && <SelfRate onRate={(r) => send({ selfRating: r })} disabled={busy} />}
        </div>
      )}

      {ex.type === "free_sentence" && (
        <FreeSentence ex={ex} text={text} setText={setText} busy={busy} result={result} onSubmit={() => send({ text })} onDone={() => onComplete(result)} />
      )}

      {err && <p role="alert" className="mt-3 rounded-lg bg-wrong-soft p-2 text-sm text-wrong">{err}</p>}
      {hintBar}
      {after}
    </div>
  );
}

function AnswerDetail({ ex, result }: { ex: PublicExercise; result: any }) {
  const a = result.correctAnswer ?? {};
  if (ex.type === "tone_identify") return <p>Âm đúng: <b>{a.pinyin}</b> — thanh {a.tone}.</p>;
  if (ex.type === "word_reading") return <p>Đáp án: <b>{a.text}</b>{a.spokenAs ? ` (khi nói đọc: ${a.spokenAs})` : ""}</p>;
  if (ex.type === "word_listening") return <p>Bạn vừa nghe: <span className="hanui text-xl">{a.text}</span> ({a.pinyin})</p>;
  if (ex.type === "sentence_order") return <p>Câu đúng: <span className="hanui text-xl">{a.sentence}</span></p>;
  if (a.text) return <p>Đáp án: <span className={/\p{Script=Han}/u.test(a.text) ? "hanui text-xl" : "font-semibold"}>{a.text}</span></p>;
  return null;
}

// Pinyin cho đoạn đọc trong bài kiểm tra: sinh bằng pinyin-pro (có thể sai với chữ đa âm).
function pinyinOf(s: string) {
  return pinyinPro(s.replace(/[，。！？、：；]/g, " "), { toneSandhi: false });
}

function FreeSentence({ ex, text, setText, busy, result, onSubmit, onDone }: { ex: PublicExercise; text: string; setText: (s: string) => void; busy: boolean; result: any; onSubmit: () => void; onDone: () => void }) {
  const p = ex.prompt;
  const [fb, setFb] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [showSample, setShowSample] = useState(false);
  async function askFeedback() {
    setLoading(true);
    try {
      setFb(await api("ai/feedback", { method: "POST", json: { exerciseId: ex.id, promptVi: p.promptVi, text, attemptId: result?.attemptId } }));
    } catch (e) {
      setFb({ ok: false, messageVi: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }
  return (
    <div>
      <p className="mb-2 font-semibold">{p.promptVi}</p>
      {p.mustUse?.length > 0 && <p className="mb-2 text-sm text-ink-soft">Cần dùng: <span className="hanui text-lg">{p.mustUse.join("、")}</span></p>}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={!!result}
        rows={3}
        lang="zh-CN"
        placeholder="Gõ bằng bộ gõ Pinyin của thiết bị…"
        className="hanui w-full rounded-lg border-2 border-grid bg-sheet p-3 text-xl focus:border-jade"
      />
      {!result ? (
        <Button className="mt-2" disabled={!text.trim() || busy} onClick={onSubmit}>Nộp câu</Button>
      ) : (
        <div className="mt-3 space-y-3">
          <Feedback ok={null}>{result.explanationVi}</Feedback>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={askFeedback} disabled={loading}>{loading ? "Gia sư đang đọc…" : "Nhờ gia sư AI nhận xét"}</Button>
            <Button variant="quiet" onClick={() => setShowSample((v) => !v)}>{showSample ? "Ẩn" : "Xem"} câu mẫu</Button>
          </div>
          {showSample && <p className="hanui text-xl">{result.correctAnswer?.sample}</p>}
          {fb && <WritingFeedbackView fb={fb} />}
          <Button onClick={onDone}>Tiếp tục</Button>
        </div>
      )}
    </div>
  );
}
