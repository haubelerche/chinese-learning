/** E2E trên viewport điện thoại, AI tắt. Tiêu chí: A1, A2, A7, A8 (docs/TESTING_AND_ACCEPTANCE.md). */
import { test, expect, type Page } from "@playwright/test";

const errors: string[] = [];
function watchConsole(page: Page) {
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
}

test.describe.serial("luồng học chính", () => {
  test("A1 · người mới: onboarding → Hôm nay → bài 1 bắt đầu bằng hướng dẫn", async ({ page }) => {
    watchConsole(page);
    await page.goto("/");
    await expect(page).toHaveURL(/onboarding/);
    await expect(page.getByText("Hoàn toàn mới")).toBeVisible();
    await page.getByRole("button", { name: "Lập kế hoạch và bắt đầu" }).click();
    await expect(page).toHaveURL(/today/);
    await expect(page.getByText("Bạn không cần biết trước Pinyin")).toBeVisible();
    await page.getByRole("button", { name: /Bắt đầu/ }).click();
    await expect(page).toHaveURL(/session/);
    await expect(page.getByRole("heading", { name: "Bạn chưa cần biết gì cả" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("A2 · làm vài bước, tải lại trang vẫn tiếp tục đúng vị trí", async ({ page }) => {
    watchConsole(page);
    await page.goto("/today");
    await page.getByRole("button", { name: "Tiếp tục buổi học" }).click();
    await expect(page.getByRole("heading", { name: "Bạn chưa cần biết gì cả" })).toBeVisible();
    // 4 thẻ hướng dẫn
    for (let k = 0; k < 4; k++) await page.getByRole("button", { name: "Tiếp", exact: true }).click();
    // Trình duyệt test không có giọng zh-CN → 6 bài nghe thanh hiện lối bỏ qua (không tính điểm)
    // (2 bài nghe thanh còn lại nằm ở phần kiểm tra cuối bài)
    for (let k = 0; k < 4; k++) await page.getByRole("button", { name: "Bỏ qua bài nghe này" }).click();
    await expect(page.getByText("Chọn pinyin đúng của 三 (ba).")).toBeVisible();
    await page.getByRole("button", { name: "sān", exact: true }).click();
    await expect(page.getByText("Đúng", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(page.getByText("10/33")).toBeVisible();
    await page.reload();
    await expect(page.getByText("10/33")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("tiến trình chỉ tính từ bài làm thật", async ({ page }) => {
    await page.goto("/progress");
    await expect(page.getByText(/Đã gặp/)).toBeVisible();
    await expect(page.getByText("Chưa có dữ liệu: chưa nhập đề cương HSK đã xác minh.", { exact: false })).toBeVisible();
  });

  test("A7 · không có AI: gia sư báo rõ trạng thái, không giả vờ", async ({ page }) => {
    await page.goto("/tutor");
    await expect(page.getByText("chưa chạy", { exact: false })).toBeVisible();
    await page.getByPlaceholder("Hỏi về bài học, ngữ pháp, cách đọc…").fill("你好 là gì?");
    await page.getByRole("button", { name: "Hỏi", exact: true }).click();
    await expect(page.getByText("Gia sư AI chưa chạy. Hãy mở Ollama", { exact: false })).toBeVisible();
  });

  test("A8 · từ chối micro không làm hỏng ứng dụng", async ({ page, context, request }) => {
    watchConsole(page);
    await context.clearPermissions();
    await request.post("/api/lessons/lesson%3Ad01/complete");
    await request.post("/api/lessons/lesson%3Ad02/complete");
    await page.addInitScript(() => {
      // giả lập người dùng bấm "Chặn" quyền micro
      Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: () => Promise.reject(new DOMException("denied", "NotAllowedError")) } });
    });
    await page.goto("/listen-speak");
    await page.getByRole("button", { name: "Bắt đầu luyện nói" }).click();
    await page.getByRole("button", { name: "Thu âm giọng của bạn" }).click();
    await expect(page.getByText("Bạn đã từ chối quyền micro")).toBeVisible();
    await page.getByRole("button", { name: /Được/ }).click();
    await expect(page.getByText("Đã ghi nhận.")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("13 màn hình mở được trên điện thoại, không tràn ngang", async ({ page }) => {
    watchConsole(page);
    for (const p of ["/today", "/review", "/hanzi", "/hanzi/%E4%BA%BA", "/roadmap", "/progress", "/listen-speak", "/read-write", "/tutor", "/settings"]) {
      await page.goto(p);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `tràn ngang ở ${p}`).toBeLessThanOrEqual(1);
    }
    expect(errors).toEqual([]);
  });

  test("sổ tay 1.000 từ: phân trang, lọc, tìm không dấu và mở nét chữ", async ({ page, request }) => {
    watchConsole(page);
    const before = await (await request.get("/api/export")).json();
    await page.goto("/hanzi");
    await expect(page.getByText("1.000 từ · 868 chữ · 23 chủ đề.", { exact: false })).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("1000 kết quả · 1–24");
    await page.getByRole("button", { name: "Sau", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText("1000 kết quả · 25–48");
    await page.getByLabel("Phạm vi", { exact: true }).selectOption("course");
    await expect(page.getByRole("status")).toHaveText("50 kết quả · 1–24");
    await page.getByLabel("Phạm vi", { exact: true }).selectOption("all");
    await page.getByLabel("Chủ đề", { exact: true }).selectOption("an-uong");
    const search = page.getByRole("textbox", { name: "Tìm trong sổ tay" });
    await search.fill("ca phe");
    await expect(page.getByRole("status")).toHaveText("1 kết quả · 1–1");
    await search.fill("ka1fei1");
    await expect(page.getByRole("status")).toHaveText("1 kết quả · 1–1");
    await page.screenshot({ path: "test-results/notebook-mobile.png", fullPage: true });
    await page.getByRole("link", { name: /咖啡/ }).click();
    await expect(page.getByRole("heading", { name: "咖啡", exact: true })).toBeVisible();
    await expect(page.getByText("kā fēi", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Xem chữ 咖" }).click();
    await expect(page.getByRole("heading", { name: "Thứ tự nét và luyện viết" })).toBeVisible();
    await expect(page.getByLabel("Thứ tự nét chữ 咖").locator("svg")).toBeVisible();
    await page.getByRole("button", { name: "Mở ô luyện viết" }).click();
    await page.getByRole("tab", { name: "Đồ theo nét", exact: true }).click();
    await expect(page.getByText("Đồ theo nét mờ, đúng thứ tự.")).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: "test-results/notebook-writing-mobile.png", fullPage: true });
    await page.goto("/hanzi");
    await page.getByRole("button", { name: "Chữ Hán", exact: true }).click();
    await page.getByRole("textbox", { name: "Tìm trong sổ tay" }).fill("咖");
    await expect(page.getByRole("link", { name: /咖/ }).first()).toBeVisible();
    await page.getByRole("textbox", { name: "Tìm trong sổ tay" }).fill("zzzzzz");
    await expect(page.getByRole("status")).toHaveText("0 kết quả");
    const after = await (await request.get("/api/export")).json();
    expect(after.tables).toEqual(before.tables);
    expect(errors).toEqual([]);
  });
});
