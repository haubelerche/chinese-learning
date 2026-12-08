---
name: speech-audio
description: Use when implementing audio playback, text-to-speech, speech-to-text, microphone permission, voice recording, shadowing, listening exercises, playback speed, pitch or tone visualization, pronunciation feedback, or the Python speech sidecar in services/speech
---

# Âm thanh, giọng nói, phát âm

## Tổng quan
Âm thanh tổng hợp **không phải** bản ghi người thật. Transcript của STT **không phải** bằng chứng về thanh điệu. Micro là tùy chọn. Đặc tả: `docs/AI_LOCAL_STACK.md` §7–10.

## Luật cứng
1. Mọi audio TTS lưu `isSynthetic = true`. UI ghi "Giọng đọc tổng hợp".
2. TTS có ba tầng: Web Speech (`zh-CN`), sidecar CPU, và sinh theo lô vào `data/audio-cache/`. Thiết bị không có giọng `zh-CN` thì ẩn nút và giải thích. Không phát giọng sai ngôn ngữ.
3. Cache audio theo `hash(text, voice, provider, speed)`.
4. STT chỉ dùng để hiểu **nội dung** câu nói (hội thoại) và đối chiếu nghe chép. Cấm suy ra điểm thanh điệu/phát âm từ transcript.
5. `PronunciationAssessor` mặc định là `Unavailable`, và UI nói rõ giới hạn. Thay vào đó có: thu âm, nghe lại, nghe mẫu, A/B, nhại, và đường cao độ có nhãn "tham khảo, không phải điểm số".
6. `getUserMedia` chỉ gọi khi người học bấm "Thu âm" lần đầu, có màn giải thích trước. Bị từ chối, không có thiết bị, hoặc không phải secure context: ẩn tính năng, đưa bài thay thế, không ném lỗi.
7. Bản ghi xóa được từng bản và tất cả. Xóa thì xóa file thật.
8. Sidecar chạy trên CPU mặc định để nhường GPU cho LLM. TTS theo lô dùng GPU chỉ khi LLM đã unload.

## Phía client
```ts
async function startRecording() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return { ok: false, reason: "insecure_or_unsupported" };
  try { return { ok: true, stream: await navigator.mediaDevices.getUserMedia({ audio: true }) }; }
  catch (e) { return { ok: false, reason: (e as DOMException).name }; }   // NotAllowedError, NotFoundError…
}
```
Điện thoại truy cập qua `http://<IP LAN>` sẽ **không** có micro. Cần HTTPS (Tailscale serve hoặc Caddy + mkcert).

## Bài nghe
Lần nghe đầu ẩn transcript và Pinyin → cho nghe lại → tốc độ 0.6/0.8/1× → gợi ý từng bậc (từ khóa, Pinyin, transcript). Ghi `hintsUsed` vào Attempt.

## Test
- E2E: deny permission → không lỗi console, block nói chuyển sang dạng thay thế.
- E2E: không có giọng `zh-CN` (mock `getVoices` trả rỗng) → nút nghe ẩn, có giải thích.
- Unit: không có code path nào map transcript sang điểm phát âm.

## Red flags
- "Whisper ra đúng chữ, vậy thanh điệu đúng".
- Xin quyền micro ngay khi tải trang.
- Gắn nhãn "giọng người bản xứ" cho TTS.
