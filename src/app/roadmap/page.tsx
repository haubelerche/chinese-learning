"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "@/client/api";
import { useApi } from "@/client/hooks";
import { Button, ErrorBox, Label, Loading, Page, Section } from "@/components/ui";

const REASON_VI: Record<string, string> = {
  onboarding: "Tạo khi bắt đầu", user_changed_settings: "Bạn đổi thời gian học", weekly_review_increase_time: "Bạn chọn tăng thời lượng", weekly_review_move_target: "Bạn chọn lùi ngày mục tiêu",
};

export default function Roadmap() {
  const { data, error, loading, reload } = useApi<any>("plan");
  const [date, setDate] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  if (loading && !data) return <Page title="Lộ trình"><Loading /></Page>;
  if (error) return <Page title="Lộ trình"><ErrorBox message={error} onRetry={reload} /></Page>;
  const { plan, forecast, lessons, phaseGate } = data;

  async function apply(option: string, payload: any = {}) {
    try {
      await api("plan/adjust", { method: "POST", json: { option, ...payload } });
      setMsg(option === "reduce_load" ? "Đã ghi nhận: giữ mục tiêu, đi chậm hơn." : "Đã tạo phiên bản kế hoạch mới. Lịch sử học được giữ nguyên.");
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <Page title="Lộ trình">
      <p className="mb-5 text-sm text-ink-soft">{plan.data.disclaimerVi}</p>

      <Section title="Dự báo tuần" note="Tính từ thời gian học và bài học hoàn thành thực tế.">
        <ul className="space-y-1">{forecast.messagesVi.map((m: string, i: number) => <li key={i}>{m}</li>)}</ul>
        {forecast.options.length > 0 && (
          <div className="mt-3 space-y-2">
            {forecast.options.map((o: any) => (
              <div key={o.key} className="rounded-lg border-2 border-grid bg-sheet p-3">
                <p className="font-semibold">{o.titleVi}</p>
                <p className="mb-2 text-sm">{o.effectVi}</p>
                {o.key === "increase_time" && <Button variant="ghost" onClick={() => apply("increase_time", { weeklyExtraMinutes: 60 })}>Thêm 60 phút/tuần</Button>}
                {o.key === "reduce_load" && <Button variant="ghost" onClick={() => apply("reduce_load")}>Giữ nhịp hiện tại</Button>}
                {o.key === "move_target" && (
                  <div className="flex flex-wrap gap-2">
                    <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="min-h-11 rounded-lg border-2 border-grid bg-sheet px-2" aria-label="Ngày mục tiêu mới" />
                    <Button variant="ghost" disabled={!date} onClick={() => apply("move_target", { newTargetDate: date })}>Đổi ngày mục tiêu</Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {msg && <p className="mt-2 text-sm text-jade">{msg}</p>}
      </Section>

      <Section title="Các giai đoạn" note={`Kế hoạch phiên bản ${plan.version} · ${plan.data.weeklyMinutesTarget} phút/tuần · ${plan.data.studyDaysPerWeek} ngày/tuần`}>
        <ol className="space-y-3">
          {plan.data.phases.map((p: any) => (
            <li key={p.key} className={`border-l-4 pl-3 ${p.contentStatus === "available" ? "border-jade" : "border-grid"}`}>
              <p className="font-semibold">{p.monthLabel}: {p.nameVi}</p>
              <p className="text-sm text-ink-soft">{p.startDate} → {p.endDate}</p>
              <p className="text-sm">{p.goalsVi.join(" · ")}</p>
              <p className="text-sm">{p.contentStatus === "available" ? <Label tone="ok">Có nội dung</Label> : <Label tone="warn">Chưa có nội dung</Label>} {p.scopeVi}</p>
              <p className="text-xs text-ink-soft">Điều kiện hoàn thành: {p.exitCriteriaVi}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Kiểm tra trước khi chuyển giai đoạn" note={<><Label>Quy tắc của ứng dụng</Label> {phaseGate.descriptionVi}</>}>
        <p>Bài nhập môn: {phaseGate.lessonsCompleted}/{phaseGate.lessonsRequired}</p>
        <p>
          Đánh giá chưa gặp: {phaseGate.assessment.total < phaseGate.assessment.minSample ? `chưa đủ dữ liệu (${phaseGate.assessment.total}/${phaseGate.assessment.minSample} câu)` : `${Math.round(phaseGate.assessment.accuracy * 100)}% đúng (${phaseGate.assessment.total} câu)`}
        </p>
        <p className="font-semibold">{phaseGate.passed ? "Đạt điều kiện." : "Chưa đạt."}</p>
      </Section>

      <Section title="Nội dung nhập môn 14 ngày" note="Phạm vi khởi đầu do ứng dụng biên soạn (bản nháp) — chưa phải giáo trình HSK. Bài sau mở khi bài trước hoàn thành.">
        <ul className="space-y-2">
          {lessons.map((l: any) => (
            <li key={l.id}>
              {l.unlocked || l.status !== "not_started" ? (
                <Link href={`/lesson/${encodeURIComponent(l.id)}`} className="flex items-center justify-between gap-2 rounded-lg bg-sheet p-3 hover:outline hover:outline-2 hover:outline-jade">
                  <span><b>Ngày {l.day}.</b> {l.titleVi}</span>
                  <span className="shrink-0 text-sm text-ink-soft">{l.status === "completed" ? "xong" : l.status === "in_progress" ? `${l.stepIndex}/${l.totalSteps}` : `${l.estimatedMinutes}′`}</span>
                </Link>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-lg p-3 text-ink-soft">
                  <span><b>Ngày {l.day}.</b> {l.titleVi}</span>
                  <span className="text-sm">chưa mở</span>
                </div>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-ochre">{data.curriculum.messageVi}</p>
      </Section>

      <Section title="Lịch sử kế hoạch">
        <ul className="text-sm">{data.history.map((h: any) => <li key={h.version}>v{h.version} · {new Date(h.createdAt).toLocaleDateString("vi-VN")} · {REASON_VI[h.reason] ?? h.reason} · {h.weeklyMinutesTarget} phút/tuần{h.isActive ? " (đang dùng)" : ""}</li>)}</ul>
      </Section>
    </Page>
  );
}
