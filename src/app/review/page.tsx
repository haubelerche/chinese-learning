"use client";
import { useState } from "react";
import Link from "next/link";
import { useApi, useStudyHeartbeat } from "@/client/hooks";
import { Button, ErrorBox, Loading, Page } from "@/components/ui";
import { CardPlayer } from "@/components/CardPlayer";

export default function Review() {
  useStudyHeartbeat(null);
  const { data, error, loading, reload } = useApi<any>("review/queue?limit=40");
  const [i, setI] = useState(0);
  const [done, setDone] = useState(0);
  if (loading && !data) return <Page title="Ôn tập"><Loading /></Page>;
  if (error) return <Page title="Ôn tập"><ErrorBox message={error} onRetry={reload} /></Page>;
  const cards = data.cards;
  if (!cards.length || i >= cards.length)
    return (
      <Page title="Ôn tập">
        <p className="mb-2 text-lg">{done ? `Bạn vừa ôn ${done} thẻ.` : "Không có thẻ nào đến hạn lúc này."}</p>
        {data.totalDue > cards.length && <p className="mb-2 text-sm text-ink-soft">Còn {data.totalDue - done} thẻ đến hạn khác.</p>}
        {data.deferred > 0 && <p className="mb-2 text-sm text-ink-soft">{data.deferred} thẻ của cùng một chữ được dời sang lượt sau để không lộ đáp án.</p>}
        <p className="mb-4 text-sm text-ink-soft">Thẻ mới được tạo khi bạn hoàn thành một bài học; lần ôn đầu tiên là ngày hôm sau.</p>
        <div className="flex gap-2">
          {data.totalDue > done && <Button onClick={() => { setI(0); setDone(0); reload(); }}>Ôn tiếp</Button>}
          <Link href="/today" className="inline-flex min-h-11 items-center rounded-lg border-2 border-jade px-4 font-semibold text-jade">Về Hôm nay</Link>
        </div>
      </Page>
    );
  return (
    <Page title="Ôn tập" aside={<span className="text-sm text-ink-soft">{i + 1}/{cards.length}{data.totalDue > cards.length ? ` · ${data.totalDue} đến hạn` : ""}</span>}>
      <CardPlayer key={cards[i].cardId} card={cards[i]} onDone={() => { setDone((d) => d + 1); setI(i + 1); }} />
    </Page>
  );
}
