"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/client/api";
import { Button, ErrorBox, Section } from "@/components/ui";

const DAYS: [string, string][] = [["mon", "T2"], ["tue", "T3"], ["wed", "T4"], ["thu", "T5"], ["fri", "T6"], ["sat", "T7"], ["sun", "CN"]];

function addYears(d: string, y: number) {
  const [a, b, c] = d.split("-").map(Number);
  return `${a + y}-${String(b).padStart(2, "0")}-${String(c).padStart(2, "0")}`;
}

export default function Onboarding() {
  const router = useRouter();
  const today = new Date().toLocaleDateString("en-CA");
  const [tz] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Ho_Chi_Minh");
  const [f, setF] = useState({
    displayName: "",
    startDate: today,
    targetDate: addYears(today, 2),
    goal: "both",
    priorExperience: "none",
    handwritingPriority: "balanced",
    micAvailable: true,
    maxCallsPerDay: 200,
    availability: { mon: 90, tue: 90, wed: 90, thu: 90, fri: 90, sat: 90, sun: 0 } as Record<string, number>,
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api("profile").then((r) => r.profile && router.replace("/today")).catch(() => {});
  }, [router]);
  const weekly = Object.values(f.availability).reduce((a, b) => a + b, 0);
  const set = (k: string, v: unknown) => setF((x) => ({ ...x, [k]: v }));

  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      await api("profile", {
        method: "POST",
        json: {
          displayName: f.displayName, timezone: tz, startDate: f.startDate, targetDate: f.targetDate, goal: f.goal,
          priorExperience: f.priorExperience, handwritingPriority: f.handwritingPriority, micAvailable: f.micAvailable,
          aiBudget: { maxCallsPerDay: Number(f.maxCallsPerDay) }, availability: f.availability,
        },
      });
      router.replace("/today");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const radio = (name: string, value: string, label: string, sub?: string) => (
    <label key={value} className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border-2 p-3 ${(f as any)[name] === value ? "border-jade bg-jade-soft" : "border-grid bg-sheet"}`}>
      <input type="radio" name={name} value={value} checked={(f as any)[name] === value} onChange={() => set(name, value)} className="mt-1 accent-[var(--jade)]" />
      <span>
        <span className="block font-medium">{label}</span>
        {sub && <span className="block text-sm text-ink-soft">{sub}</span>}
      </span>
    </label>
  );

  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-8">
      <div className="mizige mb-6 flex h-28 w-28 items-center justify-center rounded-md">
        <span className="han text-7xl">学</span>
      </div>
      <h1 className="mb-2 text-3xl font-bold leading-tight">Bắt đầu học tiếng Trung từ con số 0</h1>
      <p className="mb-8 text-ink-soft">
        Vài câu hỏi để lập kế hoạch cho bạn. Mọi thứ đều đổi được sau trong Cài đặt. Ứng dụng không hứa chắc bạn sẽ đạt HSK 5 — nó giúp bạn học đều và biết mình đang ở đâu.
      </p>

      <Section title="Bạn đã học tiếng Trung chưa?">
        <div className="grid gap-2">
          {radio("priorExperience", "none", "Hoàn toàn mới", "Chưa biết Pinyin, thanh điệu hay chữ Hán. Bài đầu tiên là bài hướng dẫn, không có bài kiểm tra.")}
          {radio("priorExperience", "some_pinyin", "Biết một ít Pinyin")}
          {radio("priorExperience", "some_hanzi", "Biết một số chữ Hán")}
          {radio("priorExperience", "studied_before", "Đã từng học bài bản")}
        </div>
        {f.priorExperience !== "none" && <p className="mt-2 text-sm text-ink-soft">Hiện ứng dụng chỉ có nội dung nhập môn 14 ngày, nên bạn vẫn bắt đầu từ bài 1 (có thể đi nhanh hơn).</p>}
      </Section>

      <Section title="Mục tiêu">
        <div className="grid gap-2">
          {radio("goal", "both", "Thi chứng chỉ và giao tiếp")}
          {radio("goal", "exam", "Chủ yếu để thi chứng chỉ")}
          {radio("goal", "communication", "Chủ yếu để giao tiếp")}
        </div>
      </Section>

      <Section title="Thời gian" note="Ngày mục tiêu là mốc bạn tự đặt. Ứng dụng sẽ báo nếu tiến độ chậm, nhưng không tự đổi mục tiêu.">
        <div className="mb-4 grid grid-cols-2 gap-3">
          <label className="text-sm">Ngày bắt đầu<input type="date" value={f.startDate} onChange={(e) => set("startDate", e.target.value)} className="mt-1 block min-h-12 w-full rounded-lg border-2 border-grid bg-sheet px-2" /></label>
          <label className="text-sm">Ngày mục tiêu<input type="date" value={f.targetDate} onChange={(e) => set("targetDate", e.target.value)} className="mt-1 block min-h-12 w-full rounded-lg border-2 border-grid bg-sheet px-2" /></label>
        </div>
        <p className="mb-2 text-sm font-medium">Số phút rảnh mỗi ngày</p>
        <div className="grid grid-cols-7 gap-1">
          {DAYS.map(([k, l]) => (
            <label key={k} className="text-center text-xs">
              {l}
              <select
                value={f.availability[k]}
                onChange={(e) => set("availability", { ...f.availability, [k]: Number(e.target.value) })}
                className="mt-1 block min-h-12 w-full rounded-lg border-2 border-grid bg-sheet text-sm"
                aria-label={`Số phút ${l}`}
              >
                {[0, 15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          ))}
        </div>
        <p className="mt-2 text-sm text-ink-soft">Tổng {weekly} phút/tuần · múi giờ {tz}</p>
      </Section>

      <Section title="Viết tay">
        <div className="grid gap-2">
          {radio("handwritingPriority", "balanced", "Cân bằng", "Nhận diện nhiều chữ, đồng thời luyện viết lại các chữ đã học.")}
          {radio("handwritingPriority", "high", "Ưu tiên viết tay")}
          {radio("handwritingPriority", "low", "Ưu tiên nhận diện", "Vẫn có bài đồ nét, nhưng không tạo thẻ ôn viết từ trí nhớ.")}
        </div>
      </Section>

      <Section title="Micro và gia sư AI">
        <label className="mb-3 flex min-h-12 items-center gap-3 rounded-lg border-2 border-grid bg-sheet p-3">
          <input type="checkbox" checked={f.micAvailable} onChange={(e) => set("micAvailable", e.target.checked)} className="h-5 w-5 accent-[var(--jade)]" />
          <span>Tôi có thể dùng micro để thu âm luyện nói <span className="block text-sm text-ink-soft">Ứng dụng chỉ xin quyền khi bạn bấm “Thu âm”.</span></span>
        </label>
        <label className="block text-sm">
          Giới hạn lượt hỏi gia sư AI mỗi ngày
          <input type="number" min={0} max={2000} value={f.maxCallsPerDay} onChange={(e) => set("maxCallsPerDay", e.target.value)} className="mt-1 block min-h-12 w-32 rounded-lg border-2 border-grid bg-sheet px-2" />
        </label>
        <p className="mt-1 text-sm text-ink-soft">Gia sư chạy bằng model Qwen trên máy của bạn (không gửi dữ liệu ra ngoài). Đặt 0 để tắt.</p>
      </Section>

      <Section title="Tên hiển thị (tuỳ chọn)">
        <input value={f.displayName} onChange={(e) => set("displayName", e.target.value)} className="min-h-12 w-full rounded-lg border-2 border-grid bg-sheet px-3" />
      </Section>

      {err && <div className="mb-3"><ErrorBox message={err} /></div>}
      <Button className="w-full text-lg" onClick={submit} disabled={busy || weekly === 0}>
        {busy ? "Đang lập kế hoạch…" : "Lập kế hoạch và bắt đầu"}
      </Button>
    </main>
  );
}
