// Chạy Vitest với cwd có ký tự ổ đĩa viết hoa (tránh lỗi nạp trùng module trên Windows khi cwd là "c:\...").
import { spawnSync } from "node:child_process";
import path from "node:path";

const cwd = process.cwd().replace(/^([a-z]):/, (_, d) => d.toUpperCase() + ":");
const bin = path.join(cwd, "node_modules", "vitest", "vitest.mjs");
const r = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(r.status ?? 1);
