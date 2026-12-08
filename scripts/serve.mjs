// Chạy Next (dev hoặc start) với cwd có ký tự ổ đĩa viết hoa — tránh lỗi nạp trùng module trên Windows khi cwd là "c:\...".
// Dùng: node scripts/serve.mjs dev|start [port]
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

const mode = process.argv[2] === "dev" ? "dev" : "start";
const port = process.argv[3] ?? process.env.PORT ?? "3000";
const root = process.cwd().replace(/^([a-z]):/, (_, d) => d.toUpperCase() + ":");
if (!fs.existsSync(path.join(root, "data", "content.db"))) {
  console.error("Chưa có data/content.db. Chạy trước: npm run setup");
  process.exit(1);
}
if (mode === "start" && !fs.existsSync(path.join(root, ".next", "BUILD_ID"))) {
  console.error("Chưa build. Chạy trước: npm run build");
  process.exit(1);
}
const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", path.join(root, "node_modules", "next", "dist", "bin", "next"), mode, "-H", "0.0.0.0", "-p", port], {
  cwd: root,
  stdio: "inherit",
  env: process.env,
});
child.on("exit", (code) => process.exit(code ?? 0));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => child.kill(s));
