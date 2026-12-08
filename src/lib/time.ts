/** Tiện ích thời gian theo múi giờ người học. Mọi hàm nhận `now` + `timezone` tường minh. */

export const DEFAULT_TZ = "Asia/Ho_Chi_Minh";

/** Ngày local dạng YYYY-MM-DD theo múi giờ IANA. */
export function localDate(now: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Độ lệch (phút) của múi giờ tại thời điểm `at`. */
function tzOffsetMinutes(at: Date, timezone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const p = Object.fromEntries(dtf.formatToParts(at).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** Thời điểm UTC của 00:00 ngày local `date` (YYYY-MM-DD). */
export function startOfLocalDay(date: string, timezone: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  const off = tzOffsetMinutes(guess, timezone);
  const result = new Date(guess.getTime() - off * 60000);
  // hiệu chỉnh nếu DST làm lệch
  const off2 = tzOffsetMinutes(result, timezone);
  return off2 === off ? result : new Date(guess.getTime() - off2 * 60000);
}

/** Thời điểm UTC kết thúc ngày local (00:00 ngày hôm sau). */
export function endOfLocalDay(date: string, timezone: string): Date {
  return startOfLocalDay(addDays(date, 1), timezone);
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  const ta = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  const tb = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
  return Math.round((tb - ta) / 86400000);
}

export const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export function weekdayOf(date: string): Weekday {
  const [y, m, d] = date.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** Thứ Hai của tuần chứa `date` (tuần bắt đầu thứ Hai). */
export function weekStart(date: string): string {
  const wd = WEEKDAYS.indexOf(weekdayOf(date));
  const back = wd === 0 ? 6 : wd - 1;
  return addDays(date, -back);
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
