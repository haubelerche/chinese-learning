"use client";
import { useEffect, useState } from "react";
import { api } from "@/client/api";
import { useApi } from "@/client/hooks";
import { zhVoices, onVoicesReady, speak } from "@/client/speech";
import { Button, ErrorBox, Label, Loading, Page, Section } from "@/components/ui";

const DAYS: [string, string][] = [["mon", "T2"], ["tue", "T3"], ["wed", "T4"], ["thu", "T5"], ["fri", "T6"], ["sat", "T7"], ["sun", "CN"]];
const STATUS_VI: Record<string, string> = { unverified: "Chưa xác minh", partially_verified: "Xác minh một phần", verified: "Đã xác minh", rejected: "Bị loại" };

export default function Settings() {
  const prof = useApi<any>("profile");
  const ai = useApi<any>("ai/status");
  const src = useApi<any>("sources");
  const recs = useApi<any>("recordings");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [avail, setAvail] = useState<Record<string, number> | null>(null);
  const [target, setTarget] = useState("");
  const [budget, setBudget] = useState(0);
  const [mic, setMic] = useState(true);
  const [hw, setHw] = useState("balanced");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voice, setVoice] = useState("");
  const [wipe, setWipe] = useState("");

  useEffect(() => {
    const p = prof.data?.profile;
    if (p && !avail) {
      setAvail(p.availability);
      setTarget(p.targetDate);
      setBudget(p.aiBudget.maxCallsPerDay);
      setMic(p.micAvailable);
      setHw(p.handwritingPriority);
    }
  }, [prof.data, avail]);
  useEffect(() => onVoicesReady(() => {
    setVoices(zhVoices());
    try {
      setVoice(localStorage.getItem("cl.voice") ?? "");
    } catch {
      /* bỏ qua */
    }
  }), []);

  if (prof.loading && !prof.data) return <Page title="Cài đặt"><Loading /></Page>;
  if (prof.error) return <Page title="Cài đặt"><ErrorBox message={prof.error} /></Page>;

  async function save() {
    setErr(null);
    try {
      const r = await api("profile", { method: "PUT", json: { availability: avail, targetDate: target, aiBudget: { maxCallsPerDay: Number(budget) }, micAvailable: mic, handwritingPriority: hw } });
      setMsg(r.newPlanVersion ? "Đã lưu. Kế hoạch được cập nhật thành phiên bản mới; lịch sử học giữ nguyên." : "Đã lưu.");
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function doImport(file: File) {
    setErr(null);
    setMsg(null);
    try {
      const json = JSON.parse(await file.text());
      if (!confirm("Nhập file sẽ THAY THẾ toàn bộ dữ liệu học hiện tại (đã tự sao lưu trước). Tiếp tục?")) return;
      const r = await api("import", { method: "POST", json });
      setMsg(`Đã khôi phục. Kiểm tra lịch sử ôn: ${r.cardsChecked} thẻ, ${r.eventsChecked} lượt ôn, phát lại FSRS khớp ${r.recomputed} lượt.`);
    } catch (e) {
      setErr(`Không nhập được: ${(e as Error).message}`);
    }
  }

  const s = ai.data;
  return (
    <Page title="Cài đặt và dữ liệu">
      <Section title="Thời gian học" note="Thay đổi sẽ tạo phiên bản kế hoạch mới; không xóa lịch sử học.">
        <div className="grid grid-cols-7 gap-1">
          {DAYS.map(([k, l]) => (
            <label key={k} className="text-center text-xs">{l}
              <select value={avail?.[k] ?? 0} onChange={(e) => setAvail({ ...avail!, [k]: Number(e.target.value) })} className="mt-1 block min-h-12 w-full rounded-lg border-2 border-grid bg-sheet text-sm">
                {[0, 15, 30, 45, 60, 90, 120, 150].map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          ))}
        </div>
        <label className="mt-3 block text-sm">Ngày mục tiêu <input type="date" value={target} onChange={(e) => setTarget(e.target.value)} className="ml-2 min-h-11 rounded-lg border-2 border-grid bg-sheet px-2" /></label>
        <label className="mt-3 block text-sm">Viết tay
          <select value={hw} onChange={(e) => setHw(e.target.value)} className="ml-2 min-h-11 rounded-lg border-2 border-grid bg-sheet px-2">
            <option value="balanced">Cân bằng</option><option value="high">Ưu tiên viết tay</option><option value="low">Ưu tiên nhận diện</option>
          </select>
        </label>
        <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={mic} onChange={(e) => setMic(e.target.checked)} className="h-5 w-5" /> Dùng micro để thu âm</label>
        <label className="mt-3 block text-sm">Lượt gia sư AI tối đa/ngày <input type="number" min={0} max={2000} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="ml-2 min-h-11 w-24 rounded-lg border-2 border-grid bg-sheet px-2" /></label>
        <Button className="mt-4" onClick={save}>Lưu thay đổi</Button>
      </Section>

      {msg && <p className="mb-4 rounded-lg bg-jade-soft p-3 text-sm">{msg}</p>}
      {err && <div className="mb-4"><ErrorBox message={err} /></div>}

      <Section title="Gia sư AI và giọng nói">
        {s ? (
          <ul className="space-y-2 text-sm">
            <li><b>Gia sư (LLM):</b> {s.llm.demo ? <Label tone="warn">DEMO — không phải AI</Label> : s.llm.status === "ready" || s.llm.status === "busy" ? <Label tone="ok">Đang chạy</Label> : <Label tone="warn">Chưa chạy</Label>} {s.llm.model} {s.llm.gpu ? `· ${s.llm.gpu}` : ""} · ngữ cảnh {s.llm.numCtx} token
              <span className="block text-ink-soft">{s.llm.detail}</span></li>
            <li><b>Đọc mẫu (TTS):</b> {s.tts.noteVi}</li>
            <li><b>Nhận dạng giọng nói (STT):</b> {s.stt.noteVi}</li>
            <li><b>Chấm phát âm:</b> {s.pronunciation.noteVi}</li>
          </ul>
        ) : <Loading text="Đang kiểm tra…" />}
        <div className="mt-3">
          <label className="text-sm">Giọng đọc tiếng Trung
            <select value={voice} onChange={(e) => { setVoice(e.target.value); try { localStorage.setItem("cl.voice", e.target.value); } catch { /* */ } speak("你好，我是越南人。"); }} className="ml-2 min-h-11 max-w-full rounded-lg border-2 border-grid bg-sheet px-2">
              <option value="">Tự chọn</option>
              {voices.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
            </select>
          </label>
          {!voices.length && <p className="mt-1 text-sm text-ochre">Thiết bị chưa có giọng zh-CN. Trên Windows: Cài đặt › Thời gian và ngôn ngữ › Giọng nói › Thêm giọng tiếng Trung (giản thể). Trên Android: cài dữ liệu giọng nói tiếng Trung cho Google TTS.</p>}
        </div>
      </Section>

      <Section title="Sao lưu, xuất và nhập">
        <p className="mb-3 text-sm text-ink-soft">File xuất chứa toàn bộ hồ sơ, bài làm, lịch ôn và lịch sử ôn. Bản ghi âm không nằm trong file. Ứng dụng cũng tự sao lưu mỗi ngày vào thư mục data/backups.</p>
        <div className="flex flex-wrap gap-2">
          <a href="/api/export" download={`hoc-tieng-trung-${new Date().toISOString().slice(0, 10)}.json`} className="inline-flex min-h-11 items-center rounded-lg bg-jade px-4 font-semibold text-sheet">Xuất dữ liệu (.json)</a>
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border-2 border-jade px-4 font-semibold text-jade">
            Nhập từ file…
            <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
          </label>
          <Button variant="ghost" onClick={async () => { const r = await api("backup", { method: "POST" }); setMsg(`Đã sao lưu: ${r.file}`); }}>Sao lưu ngay</Button>
        </div>
      </Section>

      <Section title="Bản ghi âm" note="Bản thu chỉ lưu trên máy chạy ứng dụng.">
        <p className="text-sm">{recs.data?.recordings?.length ?? 0} bản ghi</p>
        <Button variant="danger" className="mt-2" disabled={!recs.data?.recordings?.length} onClick={async () => { await api("recordings", { method: "DELETE" }); recs.reload(); setMsg("Đã xóa tất cả bản ghi âm."); }}>Xóa tất cả bản ghi âm</Button>
      </Section>

      <div id="sources" className="scroll-mt-6">
      <Section title="Nguồn dữ liệu" note={src.data?.scope}>
        <ul className="space-y-3 text-sm">
          {src.data?.sources?.map((x: any) => (
            <li key={x.id} className="border-l-4 border-grid pl-3">
              <p className="font-semibold">{x.title} <Label tone={x.verificationStatus === "verified" ? "ok" : "warn"}>{STATUS_VI[x.verificationStatus]}</Label></p>
              {x.url && <p className="break-all"><a className="underline" href={x.url} target="_blank" rel="noreferrer">{x.url}</a></p>}
              <p className="text-ink-soft">Phiên bản: {x.version ?? "chưa rõ"} · Kiểm tra: {x.checkedAt ?? "chưa"} · Giấy phép: {x.license}</p>
              <p className="text-ink-soft">{x.notes}</p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-ink-soft">Phiên bản nội dung: {src.data?.contentVersion} · nhập lúc {src.data?.importedAt}</p>
      </Section>
      </div>

      <Section title="Xóa toàn bộ dữ liệu học" note="Ứng dụng tự sao lưu trước khi xóa. Gõ XOA để xác nhận.">
        <div className="flex gap-2">
          <input value={wipe} onChange={(e) => setWipe(e.target.value)} className="min-h-11 w-28 rounded-lg border-2 border-grid bg-sheet px-2" aria-label="Gõ XOA" />
          <Button variant="danger" disabled={wipe !== "XOA"} onClick={async () => { const r = await api("data/wipe", { method: "POST", json: { confirm: wipe } }); alert(`Đã xóa. Bản sao lưu: ${r.backup}`); window.location.href = "/onboarding"; }}>Xóa dữ liệu</Button>
        </div>
      </Section>
    </Page>
  );
}
