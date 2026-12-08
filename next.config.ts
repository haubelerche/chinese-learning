import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cho phép truy cập dev server từ điện thoại trong LAN / Tailscale.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "*.ts.net"],
  serverExternalPackages: ["hanzi-writer-data"],
};

export default nextConfig;
