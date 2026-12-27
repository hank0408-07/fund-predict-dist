#!/usr/bin/env node
// 零依赖发布前检查：币种白名单、快照完整性、旧文案/旧数据源残留、关键脚本语法。
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const ok = [];
const EXPECTED = ['BTC','ETH','ZEC','SOL','XRP','HYPE','NEAR','UNI','DOGE','SUI','PEPE','BNB','TAO','PUMP','LINK','LTC','WLD','AVAX','AAVE','XLM','HBAR','STRK','BCH','ONDO','ADA','TIA','APT','ENA','TRUMP','OP','TRX','ICP','GT','PENGU','ARB','MOVE','ETC','VIRTUAL','ETHFI','SHIB'];
const FORBIDDEN = ['BLESS','SAGA','DOGS','MOVR'];
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
for (const f of ['src/crypto.js','src/futures.js','coi-sw.js']) {
  try { execFileSync(process.execPath, ['--check', path.join(root, f)], { stdio: 'pipe' }); ok.push('syntax '+f); }
  catch (e) { errors.push('syntax failed '+f+': '+String(e.stderr || e)); }
}
let snap = null;
try {
  const ctx = { window: {} };
  vm.runInNewContext(read('src/crypto-snapshot.js'), ctx, { timeout: 5000 });
  snap = ctx.window.CRYPTO_SNAPSHOT;
  ok.push('snapshot parses');
} catch (e) { errors.push('snapshot parse failed: '+e.message); }
if (snap) {
  if (snap.v !== 3) errors.push('snapshot version expected 3, got '+snap.v);
  const syms = (snap.coins || []).map(c => c.sym);
  if (syms.length !== 40 || syms.join(',') !== EXPECTED.join(',')) errors.push('coin whitelist mismatch: '+syms.length);
  for (const bad of FORBIDDEN) if (syms.includes(bad)) errors.push('forbidden coin present: '+bad);
  if (!Number.isFinite(snap.ts) || Math.abs(Date.now() - snap.ts) > 7 * 86400e3) errors.push('snapshot timestamp looks invalid/too old');
  for (const k of ['daily','m15','h1']) {
    if (!snap[k]) { errors.push('missing snapshot series '+k); continue; }
    let rows = 0;
    for (const c of syms) {
      const gate = c + '_USDT', s = snap[k][gate];
      if (!s || !Array.isArray(s.r) || !Number.isFinite(s.t0) || !Number.isFinite(s.iv)) { errors.push(k+' bad series '+gate); continue; }
      if (s.r.length < 120) errors.push(k+' too short '+gate+': '+s.r.length);
      rows += s.r.length;
      for (let i = 0; i < s.r.length; i++) {
        const r = s.r[i];
        if (!Array.isArray(r) || r.length !== 5 || r.some(v => !Number.isFinite(v) || v < 0)) { errors.push(k+' bad row '+gate+'#'+i); break; }
      }
    }
    ok.push(k+' rows='+rows);
  }
  for (const c of syms) {
    const tk = snap.tickers && snap.tickers[c+'_USDT'];
    if (!tk || !(+tk.last > 0)) errors.push('missing ticker '+c);
  }
}
const cryptoJs = read('src/crypto.js'), futuresJs = read('src/futures.js'), html = read('crypto.html');
if (/binance\.com|api\.binance/i.test(cryptoJs + futuresJs)) errors.push('binance endpoint still referenced');
if (/\/spot\//.test(cryptoJs + futuresJs)) errors.push('spot endpoint still referenced');
for (const bad of FORBIDDEN) if (new RegExp('"'+bad+'"').test(cryptoJs) || new RegExp('"'+bad+'"').test(futuresJs)) errors.push('forbidden coin in scripts: '+bad);
if (!html.includes('不构成投资建议')) errors.push('crypto.html missing risk disclaimer');
if (html.includes('75 个主流币种') || html.includes('Binance 公共行情')) errors.push('crypto.html still has old spot/75-coin copy');
if (!html.includes('数据口径与风险说明')) errors.push('crypto.html missing data/risk details');
if ((html.match(/<div\b/g) || []).length !== (html.match(/<\/div>/g) || []).length) errors.push('crypto.html div tags unbalanced');
ok.push('html copy/disclaimer/div balance');
if (errors.length) {
  console.error('FAIL\n- ' + errors.join('\n- '));
  process.exit(1);
}
console.log('PASS\n- ' + ok.join('\n- '));
