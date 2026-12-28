#!/usr/bin/env node
// 零依赖发布前检查：币种池、快照完整性、旧文案/旧数据源残留、关键脚本语法。
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const ok = [];
const FORBIDDEN = ['BLESS','DOGS','SAGA','MOVR','USD1','XAU','XAG','PAXG','NVDA','TSLA','AAPL','SPY','QQQ','EURUSD','GBPUSD'];
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
for (const f of ['src/crypto.js','src/futures.js','coi-sw.js']) {
  try { execFileSync(process.execPath, ['--check', path.join(root, f)], { stdio: 'pipe' }); ok.push('syntax '+f); }
  catch (e) { errors.push('syntax failed '+f+': '+String(e.stderr || e)); }
}
let snap = null;
try {
  const ctx = { window: {} };
  vm.runInNewContext(read('src/crypto-snapshot.js'), ctx, { timeout: 8000 });
  snap = ctx.window.CRYPTO_SNAPSHOT;
  ok.push('snapshot parses');
} catch (e) { errors.push('snapshot parse failed: '+e.message); }
if (snap) {
  if (snap.v !== 4) errors.push('snapshot version expected 4, got '+snap.v);
  const coins = snap.coins || [];
  const syms = coins.map(c => c.sym);
  if (coins.length < 200) errors.push('coin pool < 200: '+coins.length);
  if (new Set(syms).size !== syms.length) errors.push('duplicate coin symbols');
  for (const bad of FORBIDDEN) if (syms.includes(bad)) errors.push('forbidden/non-crypto coin present: '+bad);
  for (const s of ['BTC','ETH','SOL','BNB','XRP','DOGE']) if (!syms.includes(s)) errors.push('missing major coin: '+s);
  if (!Number.isFinite(snap.ts) || Math.abs(Date.now() - snap.ts) > 7 * 86400e3) errors.push('snapshot timestamp looks invalid/too old');
  for (const k of ['daily','h1']) {
    if (!snap[k]) { errors.push('missing snapshot series '+k); continue; }
    let rows = 0, minLen = 1e9;
    for (const c of coins) {
      const gate = c.gate || (c.sym + '_USDT'), s = snap[k][gate];
      if (!s || !Array.isArray(s.r) || !Number.isFinite(s.t0) || !Number.isFinite(s.iv)) { errors.push(k+' bad series '+gate); continue; }
      const need = k === 'daily' ? 60 : 95;
      if (s.r.length < need) errors.push(k+' too short '+gate+': '+s.r.length);
      minLen = Math.min(minLen, s.r.length);
      rows += s.r.length;
      for (let i = 0; i < s.r.length; i++) {
        const r = s.r[i];
        if (!Array.isArray(r) || r.length !== 5 || r.some(v => !Number.isFinite(v) || v < 0)) { errors.push(k+' bad row '+gate+'#'+i); break; }
      }
    }
    ok.push(k+' coins='+coins.length+' rows='+rows+' minLen='+minLen);
  }
  for (const c of coins) {
    const gate = c.gate || (c.sym + '_USDT'), tk = snap.tickers && snap.tickers[gate];
    if (!tk || !(+tk.last > 0)) errors.push('missing ticker '+c.sym);
  }
}
const cryptoJs = read('src/crypto.js'), futuresJs = read('src/futures.js'), html = read('crypto.html');
if (/binance\.com|api\.binance/i.test(cryptoJs + futuresJs)) errors.push('binance endpoint still referenced');
if (/\/spot\//.test(cryptoJs + futuresJs)) errors.push('spot endpoint still referenced');
if (!/GATE_TICKERS\s*=\s*GATE_BASE\s*\+\s*"\/tickers"/.test(cryptoJs)) errors.push('missing bulk ticker endpoint in crypto.js');
if (!/function finalizeScores/.test(cryptoJs)) errors.push('missing cross-section finalizeScores');
if (!/longOnly:\s*true/.test(futuresJs) || !/minDailyScore:\s*52/.test(futuresJs)) errors.push('futures.js missing long-only / daily score filter');
if (!/shortlist:\s*16/.test(futuresJs)) errors.push('futures.js missing shortlist limit');
for (const bad of FORBIDDEN) if (new RegExp('"'+bad+'"').test(cryptoJs) || new RegExp('"'+bad+'"').test(futuresJs)) errors.push('forbidden coin in scripts: '+bad);
if (!html.includes('不构成投资建议')) errors.push('crypto.html missing risk disclaimer');
if (/75 个主流币种|只取 40 个|白名单 40 个/.test(html)) errors.push('crypto.html still has old 40/75-coin copy');
if (!html.includes('数据口径与风险说明')) errors.push('crypto.html missing data/risk details');
if ((html.match(/<div\b/g) || []).length !== (html.match(/<\/div>/g) || []).length) errors.push('crypto.html div tags unbalanced');
ok.push('html copy/disclaimer/div balance');
if (errors.length) {
  console.error('FAIL\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log('PASS\n- ' + ok.join('\n- '));
