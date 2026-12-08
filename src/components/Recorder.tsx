"use client";
/** Thu âm để tự nghe lại. Xin quyền micro chỉ khi người học bấm. Từ chối → ẩn, không lỗi. */
import { useEffect, useRef, useState } from "react";

type State = "idle" | "asking" | "recording" | "done" | "denied" | "unsupported";

export function Recorder({ exerciseId, onRecorded }: { exerciseId?: string; onRecorded?: (id: string | null) => void }) {
  const [state, setState] = useState<State>("idle");
  const [url, setUrl] = useState<string | null>(null);
  const [recId, setRecId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  useEffect(() => {
    if (typeof window !== "undefined" && (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")) {
      setState("unsupported");
      setReason(!window.isSecureContext ? "Trang đang mở qua HTTP không bảo mật nên trình duyệt chặn micro (cần HTTPS hoặc localhost)." : "Trình duyệt không hỗ trợ thu âm.");
    }
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function start() {
    setState("asking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunks.current = [];
      mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: mr.mimeType || "audio/webm" });
        setUrl(URL.createObjectURL(blob));
        setState("done");
        try {
          const r = await fetch(`/api/recordings${exerciseId ? `?exerciseId=${encodeURIComponent(exerciseId)}` : ""}`, { method: "POST", headers: { "content-type": blob.type }, body: blob });
          const j = await r.json();
          setRecId(j.id ?? null);
          onRecorded?.(j.id ?? null);
        } catch {
          onRecorded?.(null);
        }
      };
      rec.current = mr;
      mr.start();
      setState("recording");
      setTimeout(() => mr.state === "recording" && mr.stop(), 15000);
    } catch (e) {
      setState("denied");
      const name = (e as DOMException).name;
      setReason(name === "NotAllowedError" ? "Bạn đã từ chối quyền micro. Bạn vẫn có thể nghe mẫu và đọc to theo." : name === "NotFoundError" ? "Không tìm thấy micro." : "Không mở được micro.");
    }
  }

  async function remove() {
    if (recId) await fetch(`/api/recordings/${recId}`, { method: "DELETE" }).catch(() => {});
    if (url) URL.revokeObjectURL(url);
    setUrl(null);
    setRecId(null);
    setState("idle");
  }

  if (state === "unsupported" || state === "denied") return <p className="text-sm text-ink-soft">{reason}</p>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {state === "idle" && (
        <button className="min-h-11 rounded-lg border-2 border-indigo px-3 font-semibold text-indigo" onClick={start}>
          Thu âm giọng của bạn
        </button>
      )}
      {state === "asking" && <span className="text-sm text-ink-soft">Đang xin quyền micro…</span>}
      {state === "recording" && (
        <button className="min-h-11 rounded-lg bg-wrong px-3 font-semibold text-sheet" onClick={() => rec.current?.stop()}>
          Dừng thu (tối đa 15 giây)
        </button>
      )}
      {state === "done" && url && (
        <>
          <audio controls src={url} className="h-10 max-w-full" />
          <button className="min-h-11 px-2 text-sm text-ink-soft underline" onClick={start}>
            Thu lại
          </button>
          <button className="min-h-11 px-2 text-sm text-wrong underline" onClick={remove}>
            Xóa bản ghi
          </button>
        </>
      )}
    </div>
  );
}
