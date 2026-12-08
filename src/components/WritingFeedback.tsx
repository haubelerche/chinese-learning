"use client";
import { Label } from "./ui";

const TYPE_VI: Record<string, string> = {
  grammar: "Ngữ pháp", word_choice: "Dùng từ", word_order: "Trật tự từ", character: "Chữ viết", missing_word: "Thiếu từ", other: "Khác",
};

/** Hiển thị phản hồi viết từ gia sư AI — tách nội dung / ngữ pháp / diễn đạt; ghi rõ trạng thái kiểm chứng. */
export function WritingFeedbackView({ fb }: { fb: any }) {
  if (!fb?.ok) return <p className="rounded-lg bg-ochre-soft p-3 text-sm text-ochre">{fb?.messageVi ?? "Gia sư chưa phản hồi được."}</p>;
  const d = fb.data;
  return (
    <div className="space-y-3 rounded-lg border-2 border-grid bg-sheet p-3 text-sm">
      <div className="flex flex-wrap gap-1">
        {fb.demo ? <Label tone="warn">DEMO — không phải AI</Label> : <Label tone="info">Gia sư AI (Qwen, chạy trên máy bạn)</Label>}
        {fb.validation === "unverified" && <Label tone="warn" title={fb.warningsVi?.join("; ")}>Chưa kiểm chứng</Label>}
      </div>
      <p>{d.overallVi}</p>
      <div>
        <p className="font-semibold">Nội dung</p>
        <p>{d.contentVi || (d.understandable ? "Câu hiểu được." : "Câu khó hiểu.")}</p>
      </div>
      <div>
        <p className="font-semibold">Ngữ pháp và dùng từ</p>
        {d.errors.length === 0 ? (
          <p>Không thấy lỗi.</p>
        ) : (
          <ul className="space-y-2">
            {d.errors.map((e: any, i: number) => (
              <li key={i} className="border-l-4 border-wrong pl-2">
                <p><Label>{TYPE_VI[e.type] ?? e.type}</Label> <span className="hanui text-base">“{e.quote}”</span></p>
                <p>{e.explanationVi}</p>
                <p>Sửa tối thiểu: <span className="hanui text-base">{e.minimalFix}</span></p>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <p className="font-semibold">Câu đã sửa</p>
        <p className="hanui text-xl">{d.correctedSentence}</p>
        <p className="text-ink-soft">{d.correctedPinyin} <span className="text-xs">(Pinyin tự động từ từ điển)</span></p>
        {d.naturalVersion && <p className="mt-1">Cách nói tự nhiên hơn: <span className="hanui text-lg">{d.naturalVersion}</span></p>}
      </div>
      <p className="font-medium">Thử lại: {d.retryPromptVi}</p>
      {fb.warningsVi?.length > 0 && <p className="text-xs text-ochre">{fb.warningsVi.join(" · ")}</p>}
      <p className="text-xs text-ink-soft">Phản hồi AI chỉ để tham khảo; không thay đổi điểm hay lịch ôn của bạn.</p>
    </div>
  );
}
