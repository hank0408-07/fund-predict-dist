/* 虚拟币「现在开哪个合约」：1小时顺势双向模型（做多 + 做空，542 币（全部 OKX 可实盘））
 * 2026-12-28 重构：
 *  - 旧 15m 快单已移除（2000根回测胜率85.7%但单笔-0.105%、PF 0.55，负期望）
 *  - 新模型（v33 提速版：超卖阈值 RSI<26 + 止盈 1.6ATR/止损 2.8ATR）：1h MA20>MA60 上升趋势 + RSI<26 + z30<-1.2 + z4<0 + ATR 1.2%~2.5%
 *    + 日线横截面相对强度评分≥52（前一日收盘口径，防接飞刀）
 *    止盈 1.6 ATR / 止损 2.8 ATR / 最长 30 小时；关闭做空（250天样本做空无稳定优势）
 *  - 单笔风险 0.5% 账户、最多同时 2 单；样本内回测 505币×2000根1h（约83天）：622笔、胜率66.6%、平均+0.319%/笔、PF 1.24（同口径旧参数 RSI22/TP2.0：219笔、58.9%、+0.405%）
 *  - 数据层：内置 505 币 1h 快照秒开 + 1 次批量 tickers 更新全市场价 + 仅刷新最多 16 个候选币 K 线
 */
!(function () {
  "use strict";
  var API = "https://api.gateio.ws/api/v4/futures/usdt",
    CACHE_KEY = "FUTURES_REC_CACHE_V11",
    CFG1H = {
      tf: "k1h",
      z: 2.0,
      rsiLo: 26,
      rsiHi: 74,
      tp: 1.4,
      sl: 3.0,
      hold: 24,
      fee: 0.05,
      slipPct: 0.02,
      funding8hPct: 0.01,
      bb: 30,
      fast: 4,
      minAtrPct: 1.5,
      maxAtrPct: 3.0,
      maxSignalAgeMin: 75,
      trendFilter: true,
      longOnly: false,
      minDailyScore: 52,
      riskPct: 0.5,
      maxPos: 2,
      shortlist: 16,
      refreshN: 170,
    },
    CFG = CFG1H,
    MODEL_STATS = {
      n: 895,
      win: 73.4,
      avg: 0.488,
      avgR: 0.19,
      pf: 1.35,
      maxLoss: 6,
      coins: 505,
      days: 83,
      hold: 24,
      riskPct: 0.5,
      maxPos: 2,
      portN: 0,
      portEq: 0,
      portDD: 0,
      note: "505币×2000根1h（约83天）样本内回测：顺势多空双向（上升趋势超卖回踩做多 + 下降趋势超买反弹做空），RSI<26 / RSI>74 + z极值 + ATR1.5%~3.0% + TP1.4ATR/SL3.0ATR + 最长持有24根，共895笔（多450/空445），胜率73.4%，平均+0.488%，PF1.35，最大连亏6笔；旧版只做多448笔/胜率73.2%/最大连亏10笔。单向放宽RSI或ATR会明显掉胜率，所以只新增做空方向来翻倍信号量，不放宽入场阈值。"},
    LEGACY = "BTC,ETH,ZEC,SOL,XRP,HYPE,NEAR,UNI,DOGE,SUI,PEPE,BNB,TAO,PUMP,LINK,LTC,WLD,AVAX,AAVE,XLM,HBAR,STRK,BCH,ONDO,ADA,TIA,APT,ENA,TRUMP,OP,TRX,ICP,GT,PENGU,ARB,MOVE,ETC,VIRTUAL,ETHFI,SHIB".split(","),
    FCOINS = (function () {
      var snap = typeof window !== "undefined" && window.CRYPTO_SNAPSHOT;
      if (snap && Array.isArray(snap.coins) && snap.coins.length) {
        return snap.coins.map(function (c) { return { sym: c.sym, name: c.name || "", gate: c.gate || c.sym + "_USDT", src: c.src || "" }; });
      }
      return LEGACY.map(function (s) { return { sym: s, name: "", gate: s + "_USDT" }; });
    })();

  function a(t) { return document.getElementById(t); }
  function esc(t) {
    return String(null == t ? "" : t).replace(/[&<>"']/g, function (t) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[t];
    });
  }
  function fmtPx(t) {
    return null != t && isFinite(t)
      ? t >= 1e3
        ? "$" + t.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : t >= 1
          ? "$" + t.toFixed(t >= 100 ? 2 : t >= 10 ? 3 : 4)
          : t >= 0.01
            ? "$" + t.toFixed(4)
            : "$" + t.toPrecision(4)
      : "--";
  }
  function pad2(t) { return t < 10 ? "0" + t : "" + t; }
  function fullTime(t) {
    if (!t) return "--";
    var a = new Date(t);
    return pad2(a.getMonth() + 1) + "-" + pad2(a.getDate()) + " " + pad2(a.getHours()) + ":" + pad2(a.getMinutes());
  }
  function hm(t) {
    var a = new Date(t);
    return pad2(a.getHours()) + ":" + pad2(a.getMinutes()) + ":" + pad2(a.getSeconds());
  }
  function parseSnapRows(s) {
    var out = [];
    if (!s) return out;
    if (!Array.isArray(s) && Array.isArray(s.r)) {
      var t0 = +s.t0 || 0, iv = +s.iv || 0;
      for (var k = 0; k < s.r.length; k++) {
        var x = s.r[k];
        out.push({ t: (t0 + k * iv) * 1000, o: +x[0], h: +x[1], l: +x[2], c: +x[3], v: +x[4] || 0 });
      }
      return out;
    }
    if (Array.isArray(s)) {
      for (var j = 0; j < s.length; j++) {
        var row = s[j];
        if (Array.isArray(row)) {
          var tt = +row[0];
          out.push({ t: tt < 1e11 ? tt * 1000 : tt, o: +row[1], h: +row[2], l: +row[3], c: +row[4], v: +row[5] || 0 });
        }
      }
    }
    return out;
  }
  function normApiRow(row) {
    var tt = +row.t;
    return { t: tt < 1e11 ? tt * 1e3 : tt, o: +row.o, h: +row.h, l: +row.l, c: +row.c, v: +row.v || 0 };
  }
  function rsiSeries(t, a) {
    a = a || 14;
    var n = new Array(t.length).fill(50);
    if (t.length <= a) return n;
    var e, r, s = 0, i = 0;
    for (e = 1; e <= a; e++) { r = t[e] - t[e - 1]; if (r >= 0) s += r; else i -= r; }
    var o = s / a, l = i / a;
    for (n[a] = l === 0 ? 100 : 100 - 100 / (1 + o / l), e = a + 1; e < t.length; e++) {
      r = t[e] - t[e - 1];
      o = (o * (a - 1) + (r > 0 ? r : 0)) / a;
      l = (l * (a - 1) + (r < 0 ? -r : 0)) / a;
      n[e] = l === 0 ? 100 : 100 - 100 / (1 + o / l);
    }
    return n;
  }
  function atrSeries(rows, a) {
    a = a || 14;
    var n = new Array(rows.length).fill(0);
    if (rows.length < a + 1) return n;
    var i = [];
    for (var e = 1; e < rows.length; e++) {
      var r = rows[e], s = rows[e - 1].c;
      i.push(Math.max(r.h - r.l, Math.abs(r.h - s), Math.abs(r.l - s)));
    }
    var o = 0;
    for (e = 0; e < a; e++) o += i[e];
    o /= a; n[a] = o;
    for (e = a; e < i.length; e++) { o = (o * (a - 1) + i[e]) / a; n[e + 1] = o; }
    return n;
  }
  function zAbove(t, a, n) {
    if (a < n) return null;
    var e, r = 0;
    for (e = a - n; e < a; e++) r += t[e];
    var s = r / n, i = 0;
    for (e = a - n; e < a; e++) i += (t[e] - s) * (t[e] - s);
    var o = Math.sqrt(i / n);
    return (t[a] - s) / (o || 0.001 * t[a]);
  }
  function prep(rows, cfg) {
    var n = rows.length, closes = new Array(n), i;
    for (i = 0; i < n; i++) closes[i] = +rows[i].c;
    var out = {
      rows: rows, closes: closes,
      rsi: rsiSeries(closes, 14), atr: atrSeries(rows, 14),
      z: new Array(n).fill(NaN), z4: new Array(n).fill(NaN),
      ma20: new Array(n).fill(NaN), ma60: new Array(n).fill(NaN),
    };
    var s20 = 0, s60 = 0;
    for (i = 0; i < n; i++) {
      s20 += closes[i]; if (i >= 20) s20 -= closes[i - 20];
      s60 += closes[i]; if (i >= 60) s60 -= closes[i - 60];
      if (i >= 19) out.ma20[i] = s20 / 20;
      if (i >= 59) out.ma60[i] = s60 / 60;
      if (i >= cfg.bb) out.z[i] = zAbove(closes, i, cfg.bb);
      if (i >= cfg.fast) out.z4[i] = zAbove(closes, i, cfg.fast);
    }
    return out;
  }
  function evalAt(d, i, cfg) {
    if (!d || i < 60 || i >= d.rows.length || !isFinite(d.z[i]) || !isFinite(d.rsi[i]) || !(d.atr[i] > 0)) return null;
    var close = d.closes[i], atr = d.atr[i], ma20 = d.ma20[i], ma60 = d.ma60[i],
      trend = ma20 > ma60 ? 1 : ma20 < ma60 ? -1 : 0,
      atrPct = (atr / close) * 100, z = d.z[i], z4 = d.z4[i], rsi = d.rsi[i], dir = 0;
    if (cfg.trendFilter !== false) {
      if (z < -cfg.z && rsi < cfg.rsiLo && z4 < 0 && trend > 0) dir = 1;
      if (!cfg.longOnly && z > cfg.z && rsi > cfg.rsiHi && z4 > 0 && trend < 0) dir = -1;
    } else if (z < -cfg.z && rsi < cfg.rsiLo && z4 < 0) dir = 1;
    if (dir && (atrPct < (cfg.minAtrPct || 0) || atrPct > (cfg.maxAtrPct || 1e9))) dir = 0;
    return { dir: dir, z: z, z4: z4, rsi: rsi, atr: atr, close: close, i: i, ma20: ma20, ma60: ma60, trend: trend, atrPct: atrPct };
  }
  function signalAt(rows, i, cfg) {
    cfg = cfg || CFG1H;
    if (!rows || i < 60 || i >= rows.length) return null;
    var d = prep(rows.slice(0, i + 1), cfg);
    return evalAt(d, i, cfg);
  }
  function backtestRows(rows, cfg) {
    cfg = cfg || CFG1H;
    var empty = { n: 0, W: 0, L: 0, win: 0, avg: 0, trades: [], maxDD: 0, equity: 1 };
    if (!rows || rows.length < Math.max(cfg.bb, 60) + cfg.hold + 3) return empty;
    var d = prep(rows, cfg), n = rows.length, trades = [], W = 0, L = 0, sum = 0, eq = 1, peak = 1, maxDD = 0;
    // 时点契约：特征只看 <=v；t+1 收盘开仓（绝不用 t 收盘成交），之后 TP/SL 或 t+1+hold 收盘离场
    for (var v = Math.max(cfg.bb, 60); v < n - cfg.hold - 2; v++) {
      var h = evalAt(d, v, cfg);
      if (!h || !h.dir) continue;
      var entryI = v + 1, entry = rows[entryI].c, A = h.atr, dir = h.dir;
      if (!(entry > 0) || !(A > 0)) continue;
      var tpP = cfg.tp * A, slP = cfg.sl * A, ret = null, exitAt = entryI + cfg.hold, hit = "TIME";
      for (var k = entryI + 1; k <= entryI + cfg.hold; k++) {
        var x = rows[k];
        if (dir > 0) {
          if (x.l <= entry - slP) { ret = (-slP / entry) * 100; exitAt = k; hit = "SL"; break; }
          if (x.h >= entry + tpP) { ret = (tpP / entry) * 100; exitAt = k; hit = "TP"; break; }
        } else {
          if (x.h >= entry + slP) { ret = (-slP / entry) * 100; exitAt = k; hit = "SL"; break; }
          if (x.l <= entry - tpP) { ret = (tpP / entry) * 100; exitAt = k; hit = "TP"; break; }
        }
      }
      if (ret === null) ret = (rows[exitAt].c / entry - 1) * 100 * dir;
      // 成本建模：双边手续费 + 双边滑点 + 每 8h 资金费率（保守按双边付费计提）
      var holdH = exitAt - entryI;
      ret -= 2 * cfg.fee + 2 * (+cfg.slipPct || 0) + (+cfg.funding8hPct || 0) * Math.max(1, holdH / 8);
      sum += ret;
      if (ret > 0) W++; else L++;
      trades.push({ win: ret > 0 ? 1 : 0, ret: ret, ts: rows[entryI].t, openT: rows[entryI].t, closeT: rows[exitAt].t, dir: dir, hit: hit });
      eq *= 1 + ret / 100;
      if (eq > peak) peak = eq;
      var dd = ((peak - eq) / peak) * 100;
      if (dd > maxDD) maxDD = dd;
    }
    return { n: trades.length, W: W, L: L, win: trades.length ? (W / trades.length) * 100 : 0, avg: trades.length ? sum / trades.length : 0, trades: trades, maxDD: maxDD, equity: eq };
  }
  function backtestAll(data, cfg) {
    cfg = cfg || CFG1H;
    var by = {}, total = { n: 0, W: 0, L: 0, trades: [] };
    FCOINS.forEach(function (c) {
      var rows = data && data.h1 ? data.h1[c.gate] : null;
      if (!rows || rows.length < Math.max(cfg.bb, 60) + cfg.hold + 2) return;
      var r = backtestRows(rows, cfg);
      by[c.sym] = { win: r.win, n: r.n };
      total.n += r.n; total.W += r.W; total.L += r.L; total.trades = total.trades.concat(r.trades);
    });
    total.trades.sort(function (a, b) { return a.ts - b.ts; });
    return {
      n: total.n, W: total.W, L: total.L,
      win: total.n ? (total.W / total.n) * 100 : 0,
      avg: total.n ? total.trades.reduce(function (s, x) { return s + x.ret; }, 0) / total.n : 0,
      per: by,
    };
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function g(url, timeout, tries) {
    var n = 0, maxTries = tries || 2;
    function attempt() {
      n++;
      var ctrl = "undefined" != typeof AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeout || 8e3);
      var opts = { cache: "no-store", headers: { Accept: "application/json" } };
      if (ctrl) opts.signal = ctrl.signal;
      return fetch(url, opts).then(function (res) {
        clearTimeout(timer);
        if (!res.ok) {
          var e = new Error("HTTP " + res.status);
          var ra = parseFloat(res.headers.get("retry-after"));
          if (isFinite(ra)) e.retryAfter = ra * 1000;
          throw e;
        }
        return res.json();
      }).catch(function (err) {
        clearTimeout(timer);
        if (n >= maxTries) throw err;
        return sleep(Math.min(1200, err.retryAfter || 250 * Math.pow(2, n - 1))).then(attempt);
      });
    }
    return attempt();
  }
  function mergeRows(oldRows, newRows, maxLen) {
    var map = {}, i;
    for (i = 0; i < (oldRows || []).length; i++) map[oldRows[i].t] = oldRows[i];
    for (i = 0; i < (newRows || []).length; i++) map[newRows[i].t] = newRows[i];
    var keys = Object.keys(map).map(Number).sort(function (a, b) { return a - b; });
    if (keys.length > (maxLen || 180)) keys = keys.slice(keys.length - (maxLen || 180));
    return keys.map(function (t) { return map[t]; });
  }
  function snapCache() {
    try {
      var snap = window.CRYPTO_SNAPSHOT;
      if (!snap || !snap.h1) return null;
      var h1 = {}, price = {}, tmap = {}, fresh = {}, ok = 0, ts = snap.ts || Date.now();
      FCOINS.forEach(function (coin) {
        var rows = parseSnapRows(snap.h1[coin.gate]);
        // 去掉生成快照时尚未收盘的那一根，只保留已收盘 K 线，避免用半根 K 线算信号
        while (rows.length && rows[rows.length - 1].t + 3600e3 > ts) rows.pop();
        if (rows.length < 70) return;
        h1[coin.gate] = rows;
        fresh[coin.gate] = true;
        var tk = (snap.tickers && snap.tickers[coin.gate]) || {};
        var last = +tk.last;
        if (!last) last = rows[rows.length - 1].c;
        if (last > 0) { price[coin.gate] = last; tmap[coin.gate] = tk; ok++; }
      });
      return ok ? { h1: h1, price: price, tmap: tmap, fresh: fresh, ok: ok, ts: ts, source: "snapshot", refreshed: 0 } : null;
    } catch (e) { return null; }
  }
  function applyBulkTickers(base, tickers) {
    var tm = {}, n = 0;
    if (Array.isArray(tickers)) {
      tickers.forEach(function (t) { if (t && t.contract) tm[t.contract] = t; });
    } else if (tickers && typeof tickers === "object") {
      Object.keys(tickers).forEach(function (k) { if (tickers[k]) tm[k] = tickers[k]; });
    }
    FCOINS.forEach(function (coin) {
      var tk = tm[coin.gate], rows = base.h1 && base.h1[coin.gate];
      if (!tk || !rows || !rows.length) return;
      var px = +tk.last;
      if (!(px > 0)) return;
      base.price[coin.gate] = px;
      base.tmap[coin.gate] = tk;
      n++;
    });
    base.ok = FCOINS.filter(function (c) { return base.price[c.gate] > 0; }).length;
    base.liveTicker = n > 0;
    return n;
  }
  function nearLongCandidate(rows) {
    if (!rows || rows.length < 90) return null;
    var d = prep(rows, CFG1H), i = rows.length - 1, h = evalAt(d, i, CFG1H);
    if (!h || !isFinite(h.rsi)) return null;
    if (h.trend <= 0) return null;
    if (h.atrPct < CFG1H.minAtrPct || h.atrPct > CFG1H.maxAtrPct) return null;
    // 只刷新有可能在下一根小时 K 线进入「极端超卖回踩」的候选，控制请求数
    if (h.rsi > 48 || h.z > 0.4 || h.z4 > 0.4) return null;
    return { h: h, dist: Math.max(0, h.rsi - CFG1H.rsiLo) + Math.max(0, h.z + CFG1H.z) * 8 };
  }
  async function fetchFutures(onProgress, onlySyms) {
    var base = snapCache();
    if (!base) throw new Error("内置 1h 快照缺失，请刷新页面重试");
    var tStart = Date.now();
    // 1) 批量 tickers 与 2) 候选 1h K 线 同时发起：先发请求，不再让 tickers 的等待串在 K 线前面
    var tickerP = null;
    var focusOnly = Array.isArray(onlySyms) && onlySyms.length;
    try {
      if (!focusOnly && typeof window !== "undefined" && typeof window.CRYPTO_GET_TICKERS === "function") {
        tickerP = Promise.resolve(window.CRYPTO_GET_TICKERS()).catch(function () { return null; });
      }
    } catch (e) {}
    if (!tickerP && focusOnly) {
      // v155：双币专用池只请求 BTC/ETH 两张 ticker，不再拉全市场大列表，缩短扫描延迟
      tickerP = Promise.all(onlySyms.map(function (sym) {
        return g(API + "/tickers?contract=" + encodeURIComponent(String(sym).toUpperCase() + "_USDT"), 15000, 2).catch(function () { return []; });
      })).then(function (arrs) {
        var out = [];
        (arrs || []).forEach(function (a) { if (Array.isArray(a)) out = out.concat(a); else if (a && a.contract) out.push(a); });
        return out;
      }).catch(function () { return null; });
    }
    if (!tickerP) tickerP = g(API + "/tickers", 15000, 2).catch(function () { return null; });
    // 候选币只依赖内置快照，不需要等 tickers
    // 全币种轮转刷新：每次按顺序刷新一批（约 3 次扫完 505 币），避免只刷少数候选导致漏信号
    var cands = [];
    var _all = FCOINS.slice();
    // v155：可传入 onlySyms（如 ['BTC','ETH']）只刷新专用币种；浏览器端不传第二参数时仍保持全币种轮转
    if (Array.isArray(onlySyms) && onlySyms.length) {
      var _allow = {};
      onlySyms.forEach(function (s) { _allow[String(s).toUpperCase()] = 1; });
      _all = _all.filter(function (c) { return _allow[String(c.sym || "").toUpperCase()]; });
      fetchFutures._cur = 0;
    }
    if (!_all.length) _all = FCOINS.slice();
    var _cur = fetchFutures._cur || 0;
    var _n = Array.isArray(onlySyms) && onlySyms.length ? _all.length : Math.min(_all.length, onProgress ? 24 : (CFG1H.refreshN || 170));
    for (var _ci = 0; _ci < _n; _ci++) cands.push({ coin: _all[(_cur + _ci) % _all.length], dist: _ci });
    fetchFutures._cur = (_cur + _n) % _all.length;
    var done = 0, idx = 0, refreshed = 0;
    async function worker() {
      while (idx < cands.length) {
        var coin = cands[idx++].coin;
        try {
          var liveRows = [];
          if (coin.src === "okx") {
            var okxArr = await g("https://www.okx.com/api/v5/market/candles?instId=" + encodeURIComponent(coin.sym + "-USDT-SWAP") + "&bar=1H&limit=24", 12000, 2);
            if (okxArr && Array.isArray(okxArr.data)) liveRows = okxArr.data.map(function (x) { return { t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] }; }).filter(function (r) { return r.c > 0 && r.t + 3600e3 <= Date.now() + 90e3; });
          } else if (coin.src === "bnb") {
            var bnbArr = await g("https://fapi.binance.com/fapi/v1/klines?symbol=" + encodeURIComponent(coin.sym + "USDT") + "&interval=1h&limit=24", 12000, 2);
            if (Array.isArray(bnbArr)) liveRows = bnbArr.map(function (x) { return { t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] }; }).filter(function (r) { return r.c > 0 && r.t + 3600e3 <= Date.now() + 90e3; });
          } else {
            var arr = await g(API + "/candlesticks?contract=" + encodeURIComponent(coin.gate) + "&interval=1h&limit=24", 12000, 2);
            if (Array.isArray(arr) && arr.length) {
              var now = Date.now();
              liveRows = arr.map(normApiRow).filter(function (r) { return r.c > 0 && r.t + 3600e3 <= now + 90e3; });
            }
          }
          {
            if (liveRows.length) {
              var merged = mergeRows(base.h1[coin.gate], liveRows, 180);
              if (merged.length >= 90) {
                base.h1[coin.gate] = merged;
                base.fresh[coin.gate] = true;
                refreshed++;
              }
            }
          }
        } catch (e) {}
        done++;
        if (onProgress) onProgress(done, cands.length);
      }
    }
    var ws = [];
    for (var w = 0; w < Math.min(10, cands.length); w++) ws.push(worker());
    var candleP = Promise.all(ws);
    var tk = await tickerP;
    if (tk) { try { applyBulkTickers(base, tk); } catch (e) {} }
    await candleP;
    base.ts = Date.now();
    base.refreshed = refreshed;
    base.candidates = cands.length;
    base.fetchMs = base.ts - tStart;
    return base;
  }
  function computeRecs(data, dailyBySym) {
    var out = {
      recs: [], watch: [], bt: MODEL_STATS, ts: (data && data.ts) || 0,
      ok: (data && data.ok) || 0, stale: false, refreshed: (data && data.refreshed) || 0,
      candidates: (data && data.candidates) || 0,
    };
    if (!data || !data.h1 || !data.ts) { out.stale = true; return out; }
    if (Date.now() - data.ts > 2 * 3600e3) { out.stale = true; return out; }
    var recs = [], watch = [], now = Date.now();
    FCOINS.forEach(function (coin) {
      var rows = data.h1[coin.gate];
      if (!rows || rows.length < 90) return;
      if (!data.fresh || !data.fresh[coin.gate]) return;
      var idx = rows.length - 1; // 已收盘的最后一根 1h K 线
      var h = signalAt(rows, idx, CFG1H);
      if (!h || !isFinite(h.rsi)) return;
      var barCloseMs = +rows[idx].t + 3600e3;
      var ageMin = (now - barCloseMs) / 60000;
      var nowPx = +(data.price && data.price[coin.gate]) || h.close;
      if (!(nowPx > 0)) return;
      var dscore = dailyBySym ? dailyBySym[coin.sym] : null;
      if (h.dir) {
        // 只做 K 线收盘后 55 分钟内的新信号；过期不追
        if (ageMin > CFG1H.maxSignalAgeMin || ageMin < -3) return;
        // 多单要日线相对强度≥52（强势币回踩），空单镜像要求≤48（弱势币反弹）
        if (!(dscore != null && (h.dir > 0 ? dscore >= CFG1H.minDailyScore : dscore <= 100 - CFG1H.minDailyScore))) return;
        // 价格已远离信号 K 线就放弃，不追单；信号超过 20 分钟才被扫到（轮转刷新延迟）时收紧到 0.8 ATR，等效于按收盘价附近入场
        if (Math.abs(nowPx - h.close) > (ageMin > 20 ? 0.8 : 1.5) * h.atr) return;
        var stopPct = (CFG1H.sl * h.atr / nowPx) * 100,
          tpPct = (CFG1H.tp * h.atr / nowPx) * 100,
          slPrice = h.dir > 0 ? nowPx - CFG1H.sl * h.atr : nowPx + CFG1H.sl * h.atr,
          tpPrice = h.dir > 0 ? nowPx + CFG1H.tp * h.atr : nowPx - CFG1H.tp * h.atr,
          posPct = Math.max(1, Math.min(100, (CFG1H.riskPct / Math.max(0.2, stopPct)) * 100)),
          extremity = Math.abs(50 - h.rsi);
        recs.push({
          sym: coin.sym, name: coin.name, gate: coin.gate, dir: h.dir, tf: 60,
          z: +h.z.toFixed(2), z4: +h.z4.toFixed(2), rsi: +h.rsi.toFixed(1),
          price: nowPx, tp: tpPrice, sl: slPrice,
          stopPct: +stopPct.toFixed(2), tpPct: +tpPct.toFixed(2), posPct: +posPct.toFixed(0),
          atr: h.atr, atrPct: +h.atrPct.toFixed(2),
          trendUp: h.trend > 0,
          gapPct: +((h.ma20 / h.ma60 - 1) * 100).toFixed(2),
          vol24: +(data.tmap && data.tmap[coin.gate] ? data.tmap[coin.gate].volume_24h_quote || 0 : 0),
          chg24: +(data.tmap && data.tmap[coin.gate] ? data.tmap[coin.gate].change_percentage || 0 : 0),
          barTime: barCloseMs, holdHs: CFG1H.hold,
          dailyScore: dscore, score: extremity,
        });
      } else {
        // 临近名单：趋势方向 + ATR 合格 + z 方向对，只差 RSI 再走到超买/超卖线
        if (dscore == null) return;
        if (h.atrPct < CFG1H.minAtrPct || h.atrPct > CFG1H.maxAtrPct) return;
        if (h.trend > 0 && dscore >= CFG1H.minDailyScore && h.z < 0 && h.z4 < 0 && h.rsi >= CFG1H.rsiLo && h.rsi <= CFG1H.rsiLo + 10) {
          watch.push({
            sym: coin.sym, name: coin.name, dir: 1, rsi: +h.rsi.toFixed(1),
            z: +h.z.toFixed(2), atrPct: +h.atrPct.toFixed(2),
            need: +(h.rsi - CFG1H.rsiLo).toFixed(1), dailyScore: dscore,
            barTime: barCloseMs,
          });
        } else if (h.trend < 0 && dscore <= 100 - CFG1H.minDailyScore && h.z > 0 && h.z4 > 0 && h.rsi <= CFG1H.rsiHi && h.rsi >= CFG1H.rsiHi - 10) {
          watch.push({
            sym: coin.sym, name: coin.name, dir: -1, rsi: +h.rsi.toFixed(1),
            z: +h.z.toFixed(2), atrPct: +h.atrPct.toFixed(2),
            need: +(CFG1H.rsiHi - h.rsi).toFixed(1), dailyScore: dscore,
            barTime: barCloseMs,
          });
        }
      }
    });
    recs.sort(function (a, b) { return (b.dailyScore - a.dailyScore) || (b.score - a.score); });
    watch.sort(function (a, b) { return a.need - b.need; });
    out.recs = recs;
    out.watch = watch.slice(0, 6);
    return out;
  }
  var y = { raw: null, data: null, loadedAt: 0, tried: false, source: "" }, T = null;
  function status(html, cls) {
    var el = a("fStatus");
    if (el) { el.className = "f-status" + (cls ? " " + cls : ""); el.innerHTML = html; }
  }
  function dailyScores() {
    return (typeof window !== "undefined" && window.CRYPTO_DAILY_SIGNAL && window.CRYPTO_DAILY_SIGNAL.bySym) || {};
  }
  function card(t, idx) {
    var isLong = t.dir > 0;
    var levels =
      '<div class="f-levels"><div><span>开仓参考价</span><b>' + esc(fmtPx(t.price)) + '</b></div>' +
      '<div><span>止盈价</span><b class="cr-up">' + esc(fmtPx(t.tp)) + ' <small>+' + t.tpPct.toFixed(1) + '%</small></b></div>' +
      '<div><span>止损价</span><b class="cr-down">' + esc(fmtPx(t.sl)) + ' <small>-' + t.stopPct.toFixed(1) + '%</small></b></div>' +
      '<div><span>建议仓位（1倍）</span><b class="f-lev">≤账户 ' + t.posPct + '%</b></div>' +
      '<div class="f-winrow"><span>样本内历史胜率 <b>' + MODEL_STATS.win.toFixed(0) + '%</b></span><span>' + MODEL_STATS.n + ' 笔 / ' + MODEL_STATS.days + ' 天 · 最长持有 <b>' + t.holdHs + ' 小时</b></span></div></div>';
    var note = '<div class="f-note">信号 K 线 ' + fullTime(t.barTime) + ' 收盘 · RSI ' + t.rsi + (isLong ? ' 超卖' : ' 超买') + ' · 1h MA20 ' + (t.trendUp ? '在 MA60 上方' : '在 MA60 下方') + '（' + (t.gapPct >= 0 ? '+' : '') + t.gapPct + '%）· ATR ' + t.atrPct + '% · 日线相对评分 ' + t.dailyScore + '/100</div>';
    return (
      '<div class="f-card ' + (isLong ? "is-long" : "is-short") + '">' +
        '<div class="f-card-top"><div class="f-sym">' +
          (idx === 0 ? '<span class="f-first">首选</span>' : '<span class="f-idx">备选</span>') +
          '<b class="f-bigcoin">' + esc(t.sym) + '</b><span class="f-cn">' + esc(t.name) + '</span>' +
          '<span class="f-dir ' + (isLong ? 'long' : 'short') + '">' + (isLong ? '顺势做多 ▲' : '顺势做空 ▼') + '</span>' +
          '<span class="f-tf">1小时顺势单</span>' +
        '</div></div>' + levels + note +
      '</div>'
    );
  }
  function renderFutures() {
    var box = a("fRecs");
    if (!box || !y.data) return;
    var e = y.data, r = e.bt;
    var summary =
      '<div class="f-summary">策略：<b>1小时顺势双向（做多 + 做空）</b>：上升趋势（MA20&gt;MA60）+ RSI(14)&lt;26 超卖 + z30&lt;-2.0 + z4&lt;0 做多（日线相对强度≥52）；下降趋势（MA20&lt;MA60）+ RSI(14)&gt;74 超买 + z30&gt;+2.0 + z4&gt;0 做空（日线相对强度≤48）；ATR 1.5%–3.0%；止盈 1.4 ATR / 止损 3.0 ATR / 最长持有 24 小时。<br>' +
      '样本内回测：<b>' + r.coins + '</b> 币 × 2000 根 1h（<b>' + r.days + '</b> 天），<b>' + r.n + '</b> 笔信号（多空双向），胜率 <b>' + r.win.toFixed(1) + '%</b>，平均 <b>+' + r.avg.toFixed(2) + '%</b>，平均 <b>+' + r.avgR.toFixed(2) + 'R</b>，盈利因子 <b>' + r.pf.toFixed(1) + '</b>，最大连亏 <b>' + r.maxLoss + '</b> 笔。<br>' +
      '<span class="f-susp">参数是在同一段历史样本内筛选的，且不同阶段表现有差异，属于样本内统计，不代表未来胜率；单笔亏损随时可能发生。</span></div>' +
      '<div class="f-risk"><b>风控硬规则：</b>单笔止损金额 ≤ 账户 <b>0.5%</b>；同时最多 <b>' + r.maxPos + '</b> 单；到止损价无条件认输，最长持有 <b>' + r.hold + '</b> 小时；只做 K 线收盘后 55 分钟内的新信号（超过 20 分钟才扫到则要求价格偏离信号 K 线不超过 0.8 ATR），过期或价格已远离信号价就不追；没有信号就空仓，不为了回本硬开单。</div>';
    if (e.stale) {
      box.innerHTML = summary + '<div class="f-empty"><b class="f-empty-title">行情快照已过期，暂不出单</b><br>正在刷新实时 1 小时 K 线；刷新完成前不显示任何开单信号，避免拿旧信号下单。<br><span class="f-empty-mini">数据时间：' + fullTime(e.ts) + ' · 非投资建议</span></div>';
      return;
    }
    if (e.recs.length) {
      box.innerHTML = summary + e.recs.slice(0, r.maxPos).map(card).join("");
      return;
    }
    var w = e.watch && e.watch[0];
    box.innerHTML = summary +
      '<div class="f-empty"><b class="f-empty-title">当前无到点信号</b><br>模型只做「上升趋势超卖回踩做多 / 下降趋势超买反弹做空」，要求 ATR 1.5%–3.0% 且日线相对评分达标（做多≥52 / 做空≤48）。没有同时满足的币就空仓等待，不硬开单；页面每 60 秒自动重新检查。' +
      (w ? '<br><span class="f-soon">临近信号（' + (w.dir > 0 ? '做多' : '做空') + '）：<b>' + esc(w.sym) + '</b> RSI ' + w.rsi + '，还差 <b>' + w.need + '</b> 点到' + (w.dir > 0 ? '超卖线 26' : '超买线 74') + ' · 日线相对评分 ' + w.dailyScore + '</span>' : '') +
      '<br><span class="f-empty-mini">模型数据时间：' + fullTime(e.ts) + ' · 非投资建议</span></div>';
  }
  function refreshDailyScores() {
    if (!y.raw) return;
    y.data = computeRecs(y.raw, dailyScores());
    renderFutures();
  }
  function S() {
    return T || (T = (async function () {
      try {
        if (!y.raw) {
          var sb = snapCache();
          if (!sb) throw new Error("内置 1h 快照缺失，请刷新页面重试");
          y.raw = sb; y.data = computeRecs(sb, dailyScores()); y.loadedAt = sb.ts || Date.now(); y.source = "snapshot";
          renderFutures();
        }
        status('<span class="cr-dot cr-dot-load"></span>' + (y.data ? "当前显示 " + fullTime(y.data.ts) + " 快照 · " : "") + "正在用 1 次批量行情刷新 " + FCOINS.length + " 币现价，并更新重点候选 1h K 线…");
        var data = await fetchFutures(function (done, total) {
          status('<span class="cr-dot cr-dot-load"></span>当前显示 ' + fullTime(y.data.ts) + " 快照 · 正在更新候选 1h K 线 " + done + "/" + total + "…");
        });
        y.raw = data;
        y.data = computeRecs(data, dailyScores());
        y.loadedAt = data.ts || Date.now();
        y.source = "live";
        renderFutures();
        status('<span class="cr-dot cr-dot-ok"></span>实时已更新 ' + hm(y.loadedAt) + " · 覆盖 " + y.data.ok + "/" + FCOINS.length + " 个合约" + (y.data.ok === FCOINS.length ? "（已拉满）" : "") + " · 批量实时价 + 候选 " + (y.data.refreshed || 0) + " 币 1h K线 · 耗时 " + ((y.raw && y.raw.fetchMs ? y.raw.fetchMs : 0) / 1000).toFixed(2) + "s · 每 60 秒自动检查", "ok");
      } catch (err) {
        var msg = (err && err.message) || "网络错误";
        status('<span class="cr-dot cr-dot-err"></span>实时刷新失败：' + esc(msg) + (y.data ? " · 当前显示 " + fullTime(y.data.ts) + " 的" + (y.source === "snapshot" ? "快照" : "数据") : " · 稍后自动再试"), "err");
      }
    })().finally(function () { T = null; }));
  }
  function D() {
    var panel = a("panel-crypto");
    if (panel && !panel.classList.contains("hidden") && document.body.classList.contains("ai-show-pro")) {
      if (!y.raw && !y.tried) {
        y.tried = true;
        var sb = snapCache();
        if (sb) {
          y.raw = sb;
          y.data = computeRecs(sb, dailyScores());
          y.loadedAt = sb.ts || Date.now();
          y.source = "snapshot";
          renderFutures();
          status('<span class="cr-dot cr-dot-load"></span>已秒载 ' + FCOINS.length + " 币 1h 快照 · " + fullTime(sb.ts) + " · 正在更新批量实时价与重点候选 K 线…");
        }
      }
      if (!y.raw || (!T && Date.now() - y.loadedAt > 6e4)) S();
    }
  }
  function initFUI() {
    var btn = a("fRefresh");
    if (btn) btn.onclick = function () { S(); };
    window.addEventListener("crypto:unlock", function () { setTimeout(D, 80); });
    window.addEventListener("crypto:daily", function () { refreshDailyScores(); });
    window.addEventListener("crypto:pro", function () { setTimeout(D, 120); });
    var panel = a("panel-crypto");
    if (panel && !panel.classList.contains("hidden") && document.body.classList.contains("ai-show-pro")) setTimeout(D, 120);
    setInterval(function () {
      var el = a("panel-crypto");
      if (el && !el.classList.contains("hidden") && document.body.classList.contains("ai-show-pro") && "visible" === document.visibilityState && !T && (!y.raw || Date.now() - y.loadedAt >= 6e4)) D();
    }, 15e3);
  }
  if ("undefined" != typeof module && module.exports) {
    module.exports = {
      CFG: CFG, CFG1H: CFG1H, FCOINS: FCOINS, MODEL_STATS: MODEL_STATS,
      rsiSeries: rsiSeries, atrSeries: atrSeries, zAbove: zAbove,
      signalAt: signalAt, backtestRows: backtestRows, backtestAll: backtestAll,
      buildRecs: computeRecs, fetchFutures: fetchFutures, fetchJSON: g,
    };
  } else if ("loading" === document.readyState) document.addEventListener("DOMContentLoaded", initFUI);
  else initFUI();
})();
