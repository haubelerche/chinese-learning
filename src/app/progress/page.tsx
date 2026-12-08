"use client";
import { useApi } from "@/client/hooks";
import { ErrorBox, Label, Loading, Page, Section } from "@/components/ui";

const SKILL_VI: Record<string, string> = { recognition: "Nhận diện mặt chữ", meaning: "Nhớ nghĩa", reading: "Nhớ cách đọc", listening: "Nhận ra khi nghe", writing: "Viết từ trí nhớ", usage: "Dùng trong ngữ cảnh" };
const MACRO_VI: Record<string, string> = { listening: "Nghe", speaking: "Nói", reading: "Đọc", writing: "Viết" };
const STATUS: [string, string, string][] = [["introduced", "mới gặp", "bg-grid"], ["learning", "đang học", "bg-ochre"], ["reviewing", "đang ôn", "bg-indigo"], ["stable", "nhớ tốt", "bg-jade"]];

function Def({ text }: { text: string }) {
  return (
    <details className="text-xs text-ink-soft">
      <summary className="cursor-pointer select-none">Cách tính</summary>
      <p className="mt-1">{text}</p>
    </details>
  );
}
const pct = (r: { percent: number | null; total: number; correct: number }) => (r.percent == null ? (r.total ? `chưa đủ dữ liệu (${r.correct}/${r.total})` : "chưa có dữ liệu") : `${r.percent}% (${r.correct}/${r.total})`);
const mins = (s: number) => `${Math.round(s / 60)} phút`;

export default function Progress() {
  const { data: d, error, loading, reload } = useApi<any>("progress");
  if (loading && !d) return <Page title="Tiến trình"><Loading /></Page>;
  if (error) return <Page title="Tiến trình"><ErrorBox message={error} onRetry={reload} /></Page>;
  const maxDay = Math.max(1, ...d.studyTime.byDay.map((x: any) => x.seconds));
  const maxUp = Math.max(1, ...d.upcoming.map((x: any) => x.count));
  return (
    <Page title="Tiến trình">
      {!d.hasData && <p className="mb-5 rounded-lg bg-sheet p-3">Chưa có bài làm nào. Các số liệu ở đây chỉ được tính từ bài bạn làm thật — hãy bắt đầu bài học đầu tiên.</p>}

      <Section title="Thời gian học">
        <p>Hôm nay {mins(d.studyTime.todaySeconds)} · 7 ngày qua {mins(d.studyTime.last7DaysSeconds)} · tổng {mins(d.studyTime.totalSeconds)}</p>
        <div className="mt-3 flex h-24 items-end gap-2" role="img" aria-label="Số phút học 7 ngày qua">
          {d.studyTime.byDay.map((x: any) => (
            <div key={x.date} className="flex flex-1 flex-col items-center gap-1">
              <div className="w-full rounded-t bg-jade" style={{ height: `${(70 * x.seconds) / maxDay}px`, minHeight: x.seconds ? 3 : 0 }} title={`${x.date}: ${mins(x.seconds)}`} />
              <span className="text-[10px] text-ink-soft">{x.date.slice(8)}</span>
            </div>
          ))}
        </div>
        <Def text={d.definitions.studyTime} />
      </Section>

      <Section title="Tiến độ so với kế hoạch tuần">
        <p>{d.planProgress.weekMinutes}/{d.planProgress.weeklyMinutesTarget} phút · {d.planProgress.lessonsThisWeek} bài hoàn thành tuần này · bài nhập môn {d.lessons.completed}/{d.lessons.total}</p>
        <p className="text-sm text-ink-soft">Tuần này theo kỹ năng: {Object.entries(d.planProgress.weekMacroMinutes).map(([k, v]) => `${MACRO_VI[k]} ${v}′`).join(" · ")}</p>
        <Def text={d.definitions.planProgress} />
      </Section>

      <Section title="Chữ và từ">
        <p>Đã gặp: <b>{d.seen.chars}</b>/{d.totals.chars} chữ, <b>{d.seen.words}</b>/{d.totals.words} từ (trong nội dung nhập môn)</p>
        <Def text={d.definitions.seen} />
        <div className="mt-3 space-y-2">
          {Object.entries(SKILL_VI).map(([k, label]) => {
            const m = d.masteryBySkill[k];
            const total = STATUS.reduce((s, [st]) => s + m[st], 0);
            return (
              <div key={k}>
                <p className="flex justify-between text-sm"><span>{label}</span><span className="text-ink-soft">nhớ tốt {m.stable} · đang ôn {m.reviewing} · đang học {m.learning} · mới gặp {m.introduced}</span></p>
                <div className="flex h-2 overflow-hidden rounded bg-grid/40" aria-hidden>
                  {total > 0 && STATUS.map(([st, , cls]) => <div key={st} className={cls} style={{ width: `${(100 * m[st]) / total}%` }} />)}
                </div>
              </div>
            );
          })}
        </div>
        <Def text={d.definitions.stable} />
        <p className="mt-1 text-xs text-ink-soft"><Label>Quy tắc của ứng dụng</Label> Mỗi năng lực được tính riêng; nhận diện tốt không tự động tính là viết được.</p>
      </Section>

      <Section title="Kết quả theo kỹ năng (4 tuần)">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="py-1 font-medium">Kỹ năng</th><th className="font-medium">Đánh giá chưa gặp</th><th className="font-medium">Luyện tập</th></tr></thead>
          <tbody>
            {Object.keys(MACRO_VI).map((k) => (
              <tr key={k} className="border-t border-grid"><td className="py-1">{MACRO_VI[k]}</td><td>{pct(d.results.assessment.byMacro[k])}</td><td>{pct(d.results.practice.byMacro[k])}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 text-xs text-ink-soft">Kỹ năng nói chưa được chấm tự động (chưa có dịch vụ chấm phát âm).</p>
        <Def text={d.definitions.skillResults} />
      </Section>

      <Section title="Tỷ lệ nhớ khi ôn có độ trễ">
        <p>Tổng: {pct(d.retention.overall)}</p>
        <p className="text-sm text-ink-soft">{Object.entries(d.retention.bySkill).filter(([, r]: any) => r.total > 0).map(([k, r]: any) => `${SKILL_VI[k]}: ${pct(r)}`).join(" · ") || "Chưa có lần ôn nào sau ≥ 1 ngày."}</p>
        <Def text={d.definitions.retention} />
      </Section>

      <Section title="Khối lượng ôn 7 ngày tới">
        <div className="flex h-20 items-end gap-2" role="img" aria-label="Số thẻ đến hạn 7 ngày tới">
          {d.upcoming.map((x: any, i: number) => (
            <div key={x.date} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px]">{x.count || ""}</span>
              <div className="w-full rounded-t bg-indigo" style={{ height: `${(50 * x.count) / maxUp}px`, minHeight: x.count ? 3 : 0 }} />
              <span className="text-[10px] text-ink-soft">{i === 0 ? "nay" : x.date.slice(8)}</span>
            </div>
          ))}
        </div>
        <Def text={d.definitions.upcoming} />
      </Section>

      <Section title="Sổ lỗi: hay nhầm">
        {d.mistakes.length ? (
          <ul className="space-y-1 text-sm">
            {d.mistakes.map((m: any, i: number) => (
              <li key={i} className="border-l-4 border-wrong pl-2">
                <span className="hanui">{m.label}</span> — {m.detailVi} <span className="text-ink-soft">({m.occurrences} lần{m.status === "improving" ? ", đang tiến bộ" : ""})</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-soft">Chưa có lỗi nào đang mở.</p>
        )}
        <Def text={d.definitions.mistakes} />
      </Section>

      <Section title="Độ bao phủ đề cương">
        {d.coverage.status === "no_curriculum" ? (
          <p className="text-ochre">Chưa có dữ liệu: chưa nhập đề cương HSK đã xác minh. {d.contentScope}</p>
        ) : (
          <p>{d.coverage.covered}/{d.coverage.total} mục</p>
        )}
        <Def text={d.definitions.coverage} />
      </Section>
    </Page>
  );
}
