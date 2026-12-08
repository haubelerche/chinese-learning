// Khởi động server production cho E2E với dữ liệu người học trống và AI tắt.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const port = process.argv[2] ?? "3200";
const root = process.cwd().replace(/^([a-z]):/, (_, d) => d.toUpperCase() + ":");
const dir = path.join(root, "data", "e2e");
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
const child = spawn(process.execPath, [path.join(root, "node_modules", "next", "dist", "bin", "next"), "start", "-p", port], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, DATA_DIR: dir, LEARNER_DB_PATH: path.join(dir, "learner.db"), CONTENT_DB_PATH: path.join(root, "data", "content.db"), AI_MODE: "none", APP_PASSCODE: "" },
});
const stop = () => child.kill();
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("exit", stop);
