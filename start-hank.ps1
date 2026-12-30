# HANK 一键启动脚本：风控 -> 实盘托管 -> 监控 -> 守护
param([switch]$Paper)
$ErrorActionPreference = 'Stop'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $dir

function Find-Node {
  $candidates = @(
    'C:\Users\Administrator\.workbuddy\binaries\node\versions\22.23.4-6\node.exe',
    (Join-Path $env:ProgramFiles 'nodejs\node.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'nodejs\node.exe')
  )
  foreach ($c in $candidates) { if ($c -and (Test-Path -LiteralPath $c)) { return $c } }
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  throw '未找到 Node.js，请先安装 Node.js 18+ 并加入 PATH'
}

function Test-HankProcess([string]$scriptName) {
  $hit = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object {
    $_.CommandLine -and ($_.CommandLine -like "*$dir*") -and ($_.CommandLine -like "*$scriptName*")
  }
  return [bool]$hit
}

function Start-HankProcess([string]$scriptName) {
  if (Test-HankProcess $scriptName) { Write-Host "[SKIP] $scriptName 已在运行"; return }
  $full = Join-Path $dir $scriptName
  if (-not (Test-Path -LiteralPath $full)) { Write-Host "[WARN] 缺少 $scriptName，跳过"; return }
  Start-Process -FilePath $nodeExe -ArgumentList "`"$full`"" -WorkingDirectory $dir -WindowStyle Hidden
  Write-Host "[START] $scriptName"
}

$nodeExe = Find-Node
Write-Host "[INFO] Node: $nodeExe"
$conf = Join-Path $dir 'auto-trade.json'
if (-not (Test-Path -LiteralPath $conf)) {
  throw '缺少 auto-trade.json，请先复制 auto-trade.json.example 并填写 OKX 配置'
}

if ($Paper) {
  $j = Get-Content -LiteralPath $conf -Raw -Encoding UTF8 | ConvertFrom-Json
  $j.mode = 'paper'
  $j | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $conf -Encoding UTF8
  Write-Host '[INFO] 已切换 paper 模式'
}

Start-HankProcess 'risk-warden.mjs'
Start-Sleep -Seconds 2
Start-HankProcess 'auto-trade.mjs'
Start-HankProcess 'monitor.mjs'
Start-Sleep -Seconds 2
Start-HankProcess 'guard.mjs'
Write-Host '[OK] 已尝试启动全部服务；可用 stop-hank.ps1 停止，或查看 auto-trade.log / guard.log。'
Write-Host '[WEB] 本机状态接口：http://127.0.0.1:8791/status'