# HANK 停止脚本：只停止本项目目录下的四个 Node 进程，不影响其他程序
$ErrorActionPreference = 'Continue'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$names = @('auto-trade.mjs', 'risk-warden.mjs', 'monitor.mjs', 'guard.mjs')
$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object {
  $_.CommandLine -and ($_.CommandLine -like "*$dir*") -and ($_.CommandLine -match 'auto-trade\.mjs|risk-warden\.mjs|monitor\.mjs|guard\.mjs')
}
if (-not $procs) { Write-Host '[OK] 没有发现本项目运行的 Node 进程'; exit 0 }
foreach ($p in $procs) {
  try {
    Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop
    Write-Host "[STOP] PID $($p.ProcessId) $($p.CommandLine)"
  } catch {
    Write-Host "[WARN] 停止 PID $($p.ProcessId) 失败：$($_.Exception.Message)"
  }
}
Write-Host '[OK] 已停止本项目托管进程。'