import { defineConfig } from "vitest/config";
import path from "node:path";

// Trên Windows, cwd có thể là "c:\..." (chữ thường) khiến Vitest nạp hai bản module.
// Chuẩn hóa ký tự ổ đĩa thành chữ hoa.
const here = import.meta.dirname.replace(/^([a-z]):/, (_, d: string) => d.toUpperCase() + ":");

export default defineConfig({
  root: here,
  resolve: { alias: { "@": path.resolve(here, "src") } },
  test: {
    include: ["src/**/*.test.ts", "tests/integration/**/*.test.ts"],
    environment: "node",
  },
});
