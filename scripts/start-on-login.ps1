# Khởi động ứng dụng khi đăng nhập Windows; Tailscale Serve chạy nền riêng.
$projectRoot = Split-Path -Parent $PSScriptRoot
$listening = Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue
if ($listening) { exit 0 }
$node = (Get-Command node.exe -ErrorAction Stop).Source
Start-Process -FilePath $node -ArgumentList @('scripts/serve.mjs', 'start') -WorkingDirectory $projectRoot -WindowStyle Hidden
