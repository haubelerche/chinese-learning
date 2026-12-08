"use client";
/** Thẻ ôn: luôn tự nhớ trước, rồi mới xem đáp án. */
import { useRef, useState } from "react";
import { submitAttempt, newSubmissionId } from "@/client/api";
import { Button, Choice, Feedback, Speak, SelfRate, SyntheticNote, useTts } from "./ui";
import { MemoryCanvas } from "./HanziWriterBox";

export interface CardView {
  cardId: string;
  cardType: string;
  skill: string;
  itemId: string;
  variantSeed: string;
  prompt: Record<string, any>;
  options?: string[];
  inputMode: "self_rate" | "pinyin_text" | "choice" | "handwriting";
  hints: { level: number; textVi: string }[];
}

const SKILL_VI: Record<string, string> = { meaning: "Nhớ nghĩa", reading: "Nhớ cách đọc", listening: "Nghe hiểu", usage: "Dùng trong câu", recognition: "Nhận diện mặt chữ", writing: "Viết từ trí nhớ" };

function dueText(iso: string | null) {
  if (!iso) return "";
  const ms = new Date(iso).getTime() - Date.now();
  const min = Math.round(ms / 60000);
  if (min < 60) return `Ôn lại sau khoảng ${Math.max(1, min)} phút.`;
  const h = Math.round(min / 60);
  if (h < 36) return `Ôn lại sau khoảng ${h} giờ.`;
  return `Ôn lại sau khoảng ${Math.round(h / 24)} ngày.`;
}

export function CardPlayer({ card, sessionId, sessionPos, onDone }: { card: CardView; sessionId?: string; sessionPos?: { blockIndex: number; itemIndex: number }; onDone: (r: any) => void }) {
  const subId = useRef(newSubmissionId());
  const started = useRef(Date.now());
  const [revealed, setRevealed] = useState(false);
  const [hints, setHints] = useState(0);
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const p = card.prompt;

  async function send(response: Record<string, unknown>, answerRevealed = false) {
    setBusy(true);
    setErr(null);
    try {
      const r = await submitAttempt({
        clientSubmissionId: subId.current, kind: "card", cardId: card.cardId, sessionId, sessionPos,
        response: { ...response, variantSeed: card.variantSeed }, durationMs: Date.now() - started.current, hintsUsed: hints, answerRevealed,
        clientCreatedAt: new Date().toISOString(),
      });
      setResult(r);
    } catch (e) {
      setErr(`Chưa lưu được (${(e as Error).message}). Bấm lại — sẽ không bị tính hai lần.`);
    } finally {
      setBusy(false);
    }
  }

  const a = result?.correctAnswer ?? {};
  const done = !!result;
  const tts = useTts();
  if (card.cardType === "audio_to_meaning" && tts === false && !done)
    return (
      <div className="rounded-lg bg-ochre-soft p-3 text-sm text-ochre">
        <p className="mb-2 font-semibold">Thẻ nghe cần giọng đọc tiếng Trung, nhưng thiết bị chưa có.</p>
        <p className="mb-3">Thẻ vẫn giữ nguyên lịch ôn (không bị tính là quên).</p>
        <Button variant="ghost" onClick={() => onDone({ skipped: true })}>Bỏ qua thẻ này</Button>
      </div>
    );

  return (
    <div>
      <p className="mb-3 text-sm text-ink-soft">{SKILL_VI[card.skill]}</p>

      {card.inputMode === "self_rate" && (
        <div>
          <div className="mizige mx-auto mb-4 flex aspect-square w-56 items-center justify-center rounded-md">
            <span className="han text-8xl">{p.hanzi}</span>
          </div>
          {!revealed && !done && (
            <div className="text-center">
              <p className="mb-3 text-sm">Nghĩ ra nghĩa của từ này trước, rồi mới mở đáp án.</p>
              <Button onClick={() => setRevealed(true)}>Tôi đã nghĩ xong — xem đáp án</Button>
            </div>
          )}
        </div>
      )}

      {card.inputMode === "pinyin_text" && (
        <div>
          <div className="mizige mx-auto mb-4 flex aspect-square w-56 items-center justify-center rounded-md">
            <span className="han text-8xl">{p.hanzi}</span>
          </div>
          {!done && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (typed.trim()) send({ text: typed });
              }}
            >
              <label className="mb-1 block text-sm" htmlFor="py">Gõ pinyin có thanh (vd. <code>ni3 hao3</code> hoặc <code>nǐ hǎo</code>)</label>
              <div className="flex gap-2">
                <input id="py" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} className="min-h-12 flex-1 rounded-lg border-2 border-grid bg-sheet px-3 text-lg focus:border-jade" />
                <Button type="submit" disabled={!typed.trim() || busy}>Kiểm tra</Button>
              </div>
            </form>
          )}
        </div>
      )}

      {card.inputMode === "choice" && (
        <div>
          {card.cardType === "audio_to_meaning" && (
            <div className="mb-4">
              <p className="mb-2">Nghe và chọn nghĩa.</p>
              <Speak text={p.audioText} />
              <SyntheticNote />
            </div>
          )}
          {card.cardType === "meaning_to_hanzi_select" && (
            <p className="mb-4">Chữ nào mang nghĩa <b>“{p.meaningVi}”</b> ({p.pinyin}){p.contextWord ? <> trong <span className="hanui">{p.contextWord}</span></> : null}?</p>
          )}
          {card.cardType === "cloze" && (
            <div className="mb-4">
              <p className="mb-1 text-sm text-ink-soft">Điền từ vào chỗ trống. {p.vi && <>Nghĩa: {p.vi}</>}</p>
              <p className="hanui text-3xl">{p.before}<span className="mx-1 inline-block min-w-12 border-b-2 border-jade">&nbsp;</span>{p.after}</p>
            </div>
          )}
          <Choice options={card.options!} han={card.cardType !== "audio_to_meaning"} disabled={done || busy} picked={picked} correctIndex={done ? (result.isCorrect ? picked : null) : null}
            onPick={(i) => { setPicked(i); send({ choiceIndex: i }); }} />
        </div>
      )}

      {card.inputMode === "handwriting" && !done && (
        <div>
          <p className="mb-2">Viết chữ có nghĩa <b>“{p.meaningVi}”</b> ({p.pinyin}){p.contextWord ? <> trong <span className="hanui">{p.contextWord}</span></> : null}.</p>
          <MemoryCanvas hanzi={String(card.itemId).replace("char:", "")} size={240} onRate={(r) => send({ selfRating: r, writingMode: "memory" })} />
        </div>
      )}

      {!done && card.hints.length > 0 && (
        <div className="mt-4 space-y-2">
          {card.hints.slice(0, hints).map((h) => <p key={h.level} className="rounded-lg bg-ochre-soft p-2 text-sm text-ochre">Gợi ý: {h.textVi}</p>)}
          {hints < card.hints.length && !revealed && (
            <button className="min-h-10 text-sm font-semibold text-ochre underline-offset-4 hover:underline" onClick={() => setHints((h) => h + 1)}>
              Gợi ý (lần này tính tối đa là “Khó”)
            </button>
          )}
        </div>
      )}
      {!done && card.inputMode !== "handwriting" && !revealed && (
        <button className="mt-2 min-h-10 text-sm text-ink-soft underline-offset-4 hover:underline" onClick={() => send({}, true)} disabled={busy}>
          Không nhớ — xem đáp án
        </button>
      )}

      {revealed && !done && (
        <div className="mt-4 space-y-3">
          <RevealBox a={card.prompt.reveal ?? null} hanzi={p.hanzi} />
          <SelfRate hinted={hints > 0} onRate={(r) => send({ selfRating: r })} disabled={busy} />
        </div>
      )}

      {err && <p role="alert" className="mt-3 rounded-lg bg-wrong-soft p-2 text-sm text-wrong">{err}</p>}

      {done && (
        <div className="mt-4 space-y-3">
          {result.isCorrect !== null && card.inputMode !== "self_rate" && card.inputMode !== "handwriting" && <Feedback ok={result.isCorrect}>{result.mistakes?.map((m: any, i: number) => <p key={i}>{m.detailVi}</p>)}</Feedback>}
          <RevealBox a={a} hanzi={a.hanzi} />
          <p className="text-sm text-ink-soft">{dueText(result.nextDueAt)}</p>
          <Button onClick={() => onDone(result)} autoFocus>Tiếp</Button>
        </div>
      )}
    </div>
  );
}

function RevealBox({ a, hanzi }: { a: any; hanzi?: string }) {
  if (!a) return null;
  return (
    <div className="rounded-lg border-2 border-grid bg-sheet p-3">
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="hanui text-4xl">{a.hanzi ?? hanzi}</span>
        <span className="text-lg">{a.pinyin}</span>
        {a.spokenAs && <span className="text-sm text-ink-soft">khi nói: {a.spokenAs}</span>}
        <Speak text={a.hanzi ?? hanzi ?? ""} compact />
      </div>
      <p className="mt-1">{a.meaningVi}</p>
      {a.noteVi && <p className="text-sm text-ink-soft">{a.noteVi}</p>}
      {a.example && (
        <p className="mt-2 text-sm">
          <span className="hanui text-lg">{a.example.zh}</span> — {a.example.vi}
        </p>
      )}
    </div>
  );
}
