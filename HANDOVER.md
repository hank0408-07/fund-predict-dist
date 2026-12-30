# HANK 系统交接与部署文档（转让版）

> 适用版本：2026-12-30（v83 源码保护 + v82 实时估值 + 审计页）
> 目标：让接手方在一台新的 Windows 电脑上把整套网站和量化托管跑起来，并能独立维护。

## 1. 系统包含什么

- **基金预测主站**：`index.html`、`outlook.html`、`rank.html`、`my.html`、`src/data.js`、`src/app.js`、`src/realtime.js` 等
- **虚拟货币量化**：`crypto.html`、`src/crypto.js`、`src/futures.js`、`src/crypto-snapshot.js`
- **实盘托管**：`auto-trade.mjs`、`risk-warden.mjs`、`guard.mjs`、`monitor.mjs`、`quant-audit.mjs`、`daily-evidence.mjs`、`audit-pack.mjs`、`quant-validate.mjs`、`contract-vars.mjs`、`factor-lab.mjs`
- **辅助页面**：`xhq.html`、`ai.html`、`weather.html`、`transcribe.html`、`zhuanshengben.html`、`account.html`、`desktop.html`、`app.html`、`audit.html`
- **手机端**：`HANK.apk`、`manifest.webmanifest`、`icon-*.png`、`app.js`
- **源码保护**：`src/protect.js`（全站接入）
- **公开审计页**：`audit.html`（实盘记录、存证链、估值与转让清单）

## 2. 不包含 / 交接前必须移出

- `auto-trade.json` 中的 OKX API Key / Secret / Passphrase
- GitHub Token、Netlify Token、个人账号、密码、Cookie
- 账户内资金、交易账户本身
- `auto-trade.log`、`auto-trade-state.json` 等含个人运行记录的文件（可删除或脱敏）
- 任何第三方平台账号

> 交接前请轮换 OKX API Key 和 GitHub Token，并只给对方新建的、仅勾选「合约交易」且不勾选「提币」的 API Key。

## 3. 环境要求

- Windows 10/11 64 位
- Node.js 18+（本项目已在 Node 22.23.4 上运行验证）
- PowerShell 5.1 或更高
- 访问 OKX 需要本机网络可通（本机原环境使用 Cloudflare WARP，可换用其他稳定代理）
- GitHub 仓库：`hank0408-07/fund-predict-dist`（Pages 发布分支 `hank-v14-live`，状态分支 `ai-state`）
- 账号登录与云同步目前复用外部 Netlify 函数：`https://cozy-eclair-9f21df.netlify.app/.netlify/functions/auth` 和 `.../sync`，接手方需把 `src/account.js` 中 `AUTH` / `API` 改为自己的地址，或在 Netlify 迁移对应函数。

## 4. 首次部署

1. 把完整源码目录放到新电脑，例如 `D:\hank\fund-predict`。
2. `node -v` 确认 Node 可用；如果 Node 不在默认路径，启动脚本会尝试自动查找。
3. 复制配置模板：
   ```powershell
   Copy-Item auto-trade.json.example auto-trade.json
   ```
   然后填入新的 OKX API 信息：
   ```json
   {
     "mode": "live",
     "okx": { "key": "你的 Key", "secret": "你的 Secret", "passphrase": "你的 Passphrase", "demo": false },
     "scanMs": 30000,
     "pollMs": 5000,
     "leverage": 3,
     "riskPct": 2,
     "dailyLossLimitPct": 3
   }
   ```
4. 配置 GitHub 推送 Token（如果还要继续自动发布网站）：
   - 不要写进 Git 仓库或前端页面；
   - 在自己的环境变量或本机私有配置里保存；
   - 建议使用 Fine-grained Token，只给 `fund-predict-dist` 仓库 Contents 读写权限。
5. 双击 `start-hank.bat`，或在 PowerShell 执行：
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\start-hank.ps1
   ```
6. 检查服务：
   - `http://127.0.0.1:8791/status` 返回托管状态
   - `http://127.0.0.1:8792/health` 返回风控服务状态（若该路由不存在，以进程和日志为准）
   - 打开 `index.html` / `crypto.html` / `audit.html`

## 5. 日常运维

- 启动：`start-hank.bat`
- 停止：`powershell -NoProfile -ExecutionPolicy Bypass -File .\stop-hank.ps1`
- 查看进程：
  ```powershell
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Select-Object ProcessId,CommandLine
  ```
- 日志：`auto-trade.log`、`guard.log`、`monitor-status.json`、`risk-warden-status.json`、`quant-audit.log`
- 状态文件：`ai-status.json`、`ai-trades.json`、`ai-audit.json`、`evidence-chain.json`、`audit-pack/manifest.json`

## 6. 数据与策略更新

- 量化体检：`node quant-audit.mjs`
- 策略每日更新：`node daily-strategy.mjs`
- 因子实验：`node factor-lab.mjs`（只读分析，不影响实盘）
- 合约变量：`node contract-vars.mjs`
- 实盘存证：`node daily-evidence.mjs`
- 审计包：`node audit-pack.mjs`
- 网站发布：按 `push_site.ps1` 逻辑推送 `hank-v14-live` 分支；每次更新公告需同步更新 `update-notice.json`、`src/update-notice.js`、`index.html`、`crypto.html`、`coi-sw.js` 版本号

> 运行 `auto-trade.mjs` 前请确认 `risk-warden.mjs` 已启动；不要让两个自动交易实例同时运行（脚本内含单实例锁）。

## 7. 安全与风控

- OKX API：只开合约交易权限，**不要开提币权限**；绑定固定出口 IP；定期轮换密钥。
- 密钥只存在本机 `auto-trade.json`，不会进入网页、不会推送到 GitHub。
- GitHub 仓库公开可见的内容不包含任何密钥；不要把 `auto-trade.json`、日志、状态文件提交到公开仓库。
- 前端保护脚本 `src/protect.js` 只是提高复制门槛，无法替代服务端鉴权；真正的资产安全靠本机隔离和最小权限。
- 实盘有风险，历史回测/短样本不代表未来收益；本系统不承诺收益。

## 8. 已知限制（务必向买方披露）

1. 当前真实实盘样本很短（约 9 单、3 天），累计略亏，不能当作长期稳定盈利证明。
2. 内部评分 94 分 S、体检 17/17 是系统自检，不是第三方独立审计。
3. 托管依赖 Windows 本机常开和网络；电脑休眠/关机/断网会停止交易。
4. 行情、基金数据依赖免费公开接口，接口变更或限流会影响展示。
5. 账号系统依赖外部 Netlify 函数，不等同于本仓库自带的完整后端。
6. 模拟盘、影子策略与真实实盘成绩不同，页面会分别标注。

## 9. 转让验收清单

- [ ] 新电脑 `node -v` 通过，`start-hank.bat` 可拉起风控、托管、监控
- [ ] `http://127.0.0.1:8791/status` 可访问且状态为 `running`
- [ ] `index.html`、`crypto.html`、`audit.html` 可打开
- [ ] 网站能读取人民币估值与人民币金额
- [ ] 账号登录/云同步地址已换成买方自己的 Netlify 函数（或买方明确接受共用）
- [ ] 所有个人密钥、Token、日志和个人数据已移除或轮换
- [ ] 买方确认已知限制并签署「不承诺收益」说明
- [ ] 交付源码压缩包、部署文档、启动/停止脚本、数据更新命令

## 10. 文件清单（核心）

```
index.html  crypto.html  audit.html  account.html  xhq.html  ai.html
app.html  desktop.html  my.html  outlook.html  rank.html
transcribe.html  weather.html  zhuanshengben.html  study.html
src/  vendor/  coi-sw.js  manifest.webmanifest  HANK.apk
auto-trade.mjs  risk-warden.mjs  guard.mjs  monitor.mjs
quant-audit.mjs  quant-validate.mjs  daily-strategy.mjs
daily-evidence.mjs  audit-pack.mjs  contract-vars.mjs  factor-lab.mjs
start-hank.ps1  start-hank.bat  stop-hank.ps1
```

最后更新：2026-12-30