"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

/** Tải dữ liệu đơn giản. */
export function useApi<T>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      setData(await api<T>(path));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  useEffect(() => {
    load();
  }, [load]);
  return { data, error, loading, reload: load, setData };
}

/**
 * Đếm thời gian học có tương tác: chỉ cộng khi tab đang hiển thị và có thao tác trong 60 giây gần nhất.
 * Gửi tối đa 30 giây mỗi lần.
 */
export function useStudyHeartbeat(sessionId?: string | null) {
  const last = useRef(Date.now());
  const acc = useRef(0);
  useEffect(() => {
    const mark = () => (last.current = Date.now());
    const evs = ["pointerdown", "keydown", "touchstart", "scroll"];
    evs.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const tick = setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - last.current < 60_000) acc.current += 5;
      if (acc.current >= 30) {
        const s = acc.current;
        acc.current = 0;
        api("activity", { method: "POST", json: { seconds: s, sessionId: sessionId ?? null } }).catch(() => {});
      }
    }, 5000);
    const flush = () => {
      if (acc.current > 0) {
        navigator.sendBeacon?.("/api/activity", new Blob([JSON.stringify({ seconds: acc.current, sessionId: sessionId ?? null })], { type: "application/json" }));
        acc.current = 0;
      }
    };
    window.addEventListener("pagehide", flush);
    return () => {
      flush();
      clearInterval(tick);
      evs.forEach((e) => window.removeEventListener(e, mark));
      window.removeEventListener("pagehide", flush);
    };
  }, [sessionId]);
}
