"use client";
/** Đọc mẫu bằng giọng tổng hợp của trình duyệt (Web Speech API). Không phải bản ghi người thật. */

let voicesCache: SpeechSynthesisVoice[] | null = null;

export function ttsSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function zhVoices(): SpeechSynthesisVoice[] {
  if (!ttsSupported()) return [];
  const all = window.speechSynthesis.getVoices();
  if (all.length) voicesCache = all;
  return (voicesCache ?? all).filter((v) => /^zh[-_](CN|Hans)/i.test(v.lang) || v.lang === "zh" || /Chinese.*Mainland|普通话|Xiaoxiao|Yunxi|Huihui|Kangkang|Yaoyao/i.test(v.name));
}

export function onVoicesReady(cb: () => void) {
  if (!ttsSupported()) return () => {};
  const h = () => cb();
  window.speechSynthesis.addEventListener("voiceschanged", h);
  cb();
  return () => window.speechSynthesis.removeEventListener("voiceschanged", h);
}

export function speak(text: string, rate = 0.85): boolean {
  if (!ttsSupported()) return false;
  const voices = zhVoices();
  if (!voices.length) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const pref = (() => {
    try {
      return localStorage.getItem("cl.voice");
    } catch {
      return null;
    }
  })();
  u.voice = voices.find((v) => v.name === pref) ?? voices.find((v) => /Xiaoxiao|Yunxi|Google/i.test(v.name)) ?? voices[0];
  u.lang = u.voice.lang;
  u.rate = rate;
  window.speechSynthesis.speak(u);
  return true;
}
