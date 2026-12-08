"use client";
/**
 * Luyện viết: hoạt ảnh nét, đồ nét (trace), viết có hướng dẫn (guided), viết từ trí nhớ (memory).
 * Không có chấm điểm AI cho chữ viết tự do: người học đối chiếu mẫu và tự đánh giá.
 */
import { useEffect, useRef, useState } from "react";
import { SelfRate } from "./ui";

type Mode = "animate" | "trace" | "guided" | "memory";

async function loadWriter() {
  const mod = await import("hanzi-writer");
  return (mod as any).default ?? mod;
}

const loader = (char: string, onLoad: (d: unknown) => void, onError: (e: unknown) => void) => {
  fetch(`/api/strokes/${encodeURIComponent(char)}`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("no data"))))
    .then(onLoad)
    .catch(onError);
};

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#2f6f62";
}

export function StrokeAnimation({ hanzi, size = 220 }: { hanzi: string; size?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const writer = useRef<any>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let alive = true;
    loadWriter().then((HW) => {
      if (!alive || !ref.current) return;
      ref.current.innerHTML = "";
      writer.current = HW.create(ref.current, hanzi, {
        width: size, height: size, padding: 12, strokeAnimationSpeed: 1, delayBetweenStrokes: 250,
        strokeColor: cssVar("--ink"), radicalColor: cssVar("--jade"), outlineColor: cssVar("--grid"),
        charDataLoader: (c: string, ok: any) => loader(c, ok, () => alive && setErr(true)),
      });
    });
    return () => {
      alive = false;
    };
  }, [hanzi, size]);
  if (err) return <p className="text-sm text-ochre">Chưa có dữ liệu thứ tự nét cho {hanzi}.</p>;
  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={ref} className="mizige rounded-md" style={{ width: size, height: size }} aria-label={`Thứ tự nét chữ ${hanzi}`} />
      <button className="min-h-11 font-semibold text-jade underline-offset-4 hover:underline" onClick={() => writer.current?.animateCharacter()}>
        Xem lại thứ tự nét
      </button>
    </div>
  );
}

export interface WritingResult {
  mode: "trace" | "guided" | "memory";
  strokeMistakes?: number;
  selfRating?: "again" | "hard" | "good" | "easy";
  hintsUsed: number;
}

export function HanziWriterBox({
  hanzi,
  allowedModes = ["trace", "guided", "memory"],
  onResult,
  prompt,
}: {
  hanzi: string;
  allowedModes?: ("trace" | "guided" | "memory")[];
  onResult: (r: WritingResult) => void;
  prompt?: React.ReactNode;
}) {
  const [mode, setMode] = useState<Mode>(allowedModes.length === 1 ? allowedModes[0] : "animate");
  const size = 260;
  return (
    <div>
      {allowedModes.length > 1 && (
        <div role="tablist" className="mb-3 flex flex-wrap gap-1 text-sm">
          {(["animate", ...allowedModes] as Mode[]).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`min-h-10 rounded-lg px-3 ${mode === m ? "bg-jade text-sheet" : "bg-sheet text-ink-soft"}`}
            >
              {{ animate: "Xem nét", trace: "Đồ theo nét", guided: "Viết có gợi ý", memory: "Viết từ trí nhớ" }[m]}
            </button>
          ))}
        </div>
      )}
      {prompt}
      {mode === "animate" && <StrokeAnimation hanzi={hanzi} size={size} />}
      {(mode === "trace" || mode === "guided") && <QuizWriter key={mode} hanzi={hanzi} size={size} outline={mode === "trace"} onDone={(m, hints) => onResult({ mode, strokeMistakes: m, hintsUsed: hints })} />}
      {mode === "memory" && <MemoryCanvas hanzi={hanzi} size={size} onRate={(r) => onResult({ mode: "memory", selfRating: r, hintsUsed: 0 })} />}
    </div>
  );
}

function QuizWriter({ hanzi, size, outline, onDone }: { hanzi: string; size: number; outline: boolean; onDone: (mistakes: number, hints: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState<null | number>(null);
  const [err, setErr] = useState(false);
  const hints = useRef(0);
  useEffect(() => {
    let alive = true;
    loadWriter().then((HW) => {
      if (!alive || !ref.current) return;
      ref.current.innerHTML = "";
      const w = HW.create(ref.current, hanzi, {
        width: size, height: size, padding: 12, showCharacter: false, showOutline: outline,
        strokeColor: cssVar("--ink"), outlineColor: cssVar("--grid"), drawingColor: cssVar("--indigo"), highlightColor: cssVar("--ochre"),
        drawingWidth: 18, showHintAfterMisses: outline ? 1 : 2,
        charDataLoader: (c: string, ok: any) => loader(c, ok, () => alive && setErr(true)),
      });
      w.quiz({
        onMistake: (s: any) => {
          if (s.mistakesOnStroke >= (outline ? 1 : 2)) hints.current++;
        },
        onComplete: (s: any) => alive && setDone(s.totalMistakes),
      });
    });
    return () => {
      alive = false;
    };
  }, [hanzi, size, outline]);
  if (err) return <p className="text-sm text-ochre">Chưa có dữ liệu nét cho {hanzi}.</p>;
  return (
    <div className="flex flex-col items-center gap-3">
      <p className="text-sm text-ink-soft">{outline ? "Đồ theo nét mờ, đúng thứ tự." : "Không có nét mờ. Viết sai nét sẽ được gợi ý."}</p>
      <div ref={ref} className="mizige touch-none rounded-md" style={{ width: size, height: size, touchAction: "none" }} />
      {done !== null && (
        <div className="w-full text-center">
          <p className="mb-2 text-sm">{done === 0 ? "Không sai nét nào." : `Sai ${done} lần.`} {outline ? "Đồ nét chưa được tính là viết từ trí nhớ." : "Viết có gợi ý chưa được tính là viết từ trí nhớ."}</p>
          <button className="min-h-11 rounded-lg bg-jade px-4 font-semibold text-sheet" onClick={() => onDone(done, hints.current)}>
            Ghi nhận và tiếp tục
          </button>
        </div>
      )}
    </div>
  );
}

/** Canvas viết tự do (chuột, cảm ứng, bút) — chữ mẫu chỉ hiện sau khi bấm "Xem mẫu". */
export function MemoryCanvas({ hanzi, size, onRate }: { hanzi: string; size: number; onRate: (r: "again" | "hard" | "good" | "easy") => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<{ x: number; y: number }[][]>([]);
  const drawing = useRef(false);
  const [revealed, setRevealed] = useState(false);
  const [count, setCount] = useState(0);

  const redraw = () => {
    const c = canvas.current!;
    const g = c.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    g.strokeStyle = cssVar("--ink");
    g.lineWidth = 9;
    g.lineCap = "round";
    g.lineJoin = "round";
    for (const s of strokes.current) {
      g.beginPath();
      s.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.stroke();
    }
  };
  useEffect(() => {
    const c = canvas.current!;
    const dpr = window.devicePixelRatio || 1;
    c.width = size * dpr;
    c.height = size * dpr;
    redraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size]);

  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * size, y: ((e.clientY - r.top) / r.height) * size };
  };
  return (
    <div className="flex flex-col items-center gap-3">
      <p className="text-sm text-ink-soft">Viết chữ từ trí nhớ vào ô bên dưới, rồi bấm “Xem mẫu” để tự đối chiếu.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <canvas
          ref={canvas}
          aria-label="Ô viết tay"
          className="mizige rounded-md"
          style={{ width: size, height: size, touchAction: "none" }}
          onPointerDown={(e) => {
            if (revealed) return;
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            drawing.current = true;
            strokes.current.push([pos(e)]);
            redraw();
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            strokes.current[strokes.current.length - 1].push(pos(e));
            redraw();
          }}
          onPointerUp={() => {
            drawing.current = false;
            setCount(strokes.current.length);
          }}
        />
        {revealed && <StrokeAnimation hanzi={hanzi} size={size} />}
      </div>
      {!revealed ? (
        <div className="flex gap-2">
          <button className="min-h-11 rounded-lg px-3 text-ink-soft underline" onClick={() => { strokes.current.pop(); setCount(strokes.current.length); redraw(); }}>
            Hoàn tác nét
          </button>
          <button className="min-h-11 rounded-lg px-3 text-ink-soft underline" onClick={() => { strokes.current = []; setCount(0); redraw(); }}>
            Xóa
          </button>
          <button className="min-h-11 rounded-lg bg-jade px-4 font-semibold text-sheet" onClick={() => setRevealed(true)}>
            {count ? "Xem mẫu" : "Không nhớ — xem mẫu"}
          </button>
        </div>
      ) : (
        <div className="w-full">
          {count === 0 ? (
            <div className="text-center">
              <p className="mb-2 text-sm text-ink-soft">Bạn xem mẫu khi chưa viết — lần này được ghi là “chưa nhớ”.</p>
              <button className="min-h-11 rounded-lg bg-jade px-4 font-semibold text-sheet" onClick={() => onRate("again")}>
                Ghi nhận và tiếp tục
              </button>
            </div>
          ) : (
            <>
              <p className="mb-2 text-center text-sm text-ink-soft">So sánh chữ của bạn với chữ mẫu (hình dạng, số nét, vị trí các bộ phận).</p>
              <SelfRate onRate={onRate} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
