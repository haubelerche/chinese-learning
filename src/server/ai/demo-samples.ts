/** Phản hồi mẫu cố định cho AI_MODE=demo. KHÔNG phải AI; UI luôn gắn nhãn DEMO. */
export const DEMO_SAMPLES: Record<string, unknown> = {
  explain: {
    replyVi: "[DEMO] Đây là câu trả lời mẫu cố định, không phải gia sư AI thật. Hãy bật Ollama để dùng gia sư.",
    examples: [{ zh: "你好！", vi: "Xin chào!" }],
    newWords: [],
    practice: null,
    offTopic: false,
  },
  hint: { hintVi: "[DEMO] Gợi ý mẫu: hãy nghe lại và chú ý thanh điệu." },
  feedback_writing: {
    understandable: true,
    overallVi: "[DEMO] Nhận xét mẫu cố định.",
    contentVi: "[DEMO]",
    errors: [],
    correctedSentence: "我是越南人。",
    naturalVersion: null,
    retryPromptVi: "[DEMO] Viết lại một câu với 是.",
  },
  mnemonic: { textVi: "[DEMO] Mẹo nhớ mẫu cố định." },
  dialogue: { replyZh: "你好！", replyVi: "Xin chào!", feedbackVi: null, newWords: [], done: false },
};
