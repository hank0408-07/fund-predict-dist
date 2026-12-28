/* 虚拟币「现在开哪个合约」：1小时顺势回踩模型（只做顺势超卖做多 / 超买做空）
 * 2026-12-28 重构：
 *  - 移除 15m 快单（2000 根回测为负期望：胜率 85.7%、单笔均值 -0.105%、PF 0.55）
 *  - 只做 1h，增加 MA20/MA60 趋势过滤、RSI 极值、ATR 波动区间过滤
 *  - 止盈 2.0 ATR / 止损 2.5 ATR / 最长 30 小时；单笔风险按账户 0.5% 计算建议仓位
 *  - 固定展示 2000 根 1h（40 币、83 天）样本统计，不再用 120 根 K 线的伪“历史胜率”
 */
!(function () {
  "use strict";
  var t = "https://api.gateio.ws/api/v4/futures/usdt",
    CACHE_KEY = "FUTURES_REC_CACHE_V10",
    CFG1H = {
      tf: "k1h",
      z: 1.2,
      rsiLo: 22,
      rsiHi: 78,
      tp: 2.0,
      sl: 2.5,
      hold: 30,
      fee: 0.05,
      bb: 30,
      fast: 4,
      minAtrPct: 1.0,
      maxAtrPct: 2.5,
      maxSignalAgeMin: 20,
      trendFilter: true,
      riskPct: 0.5,
      maxPos: 2,
    },
    CFG = CFG1H,
    /* 固定研究统计：40 个 Gate USDT 永续合约 × 2000 根 1h（2026-10-05 ~ 2026-12-28，约 83 天）
     * 参数在同一段样本内筛选，属于样本内回测，存在过拟合风险；不是未来胜率承诺。 */
    MODEL_STATS = {
      n: 29,
      win: 86.2,
      avg: 2.34,
      avgR: 0.52,
      pf: 5.6,
      maxLoss: 1,
      coins: 40,
      days: 83,
      hold: 30,
      riskPct: 0.5,
      maxPos: 2,
      note: "40币×2000根1h样本内回测（83天，共29笔原始信号；按单笔风险0.5%顺序复利最大回撤约0.5%，最大连亏1笔）。样本少且参数在同段样本筛选，不代表未来表现。",
      portfolioNote: "若同时最多持2单、每单风险0.5%，同一段样本可成交17笔、胜率82.4%、账户累计约+4.0%、最大回撤约0.5%。",
    },
    FCOINS = [
      { sym: "BTC", name: "比特币", gate: "BTC_USDT" },
      { sym: "ETH", name: "以太坊", gate: "ETH_USDT" },
      { sym: "ZEC", name: "Zcash", gate: "ZEC_USDT" },
      { sym: "SOL", name: "Solana", gate: "SOL_USDT" },
      { sym: "XRP", name: "瑞波币", gate: "XRP_USDT" },
      { sym: "HYPE", name: "Hyperliquid", gate: "HYPE_USDT" },
      { sym: "NEAR", name: "NEAR", gate: "NEAR_USDT" },
      { sym: "UNI", name: "Uniswap", gate: "UNI_USDT" },
      { sym: "DOGE", name: "狗狗币", gate: "DOGE_USDT" },
      { sym: "SUI", name: "Sui", gate: "SUI_USDT" },
      { sym: "PEPE", name: "Pepe", gate: "PEPE_USDT" },
      { sym: "BNB", name: "币安币", gate: "BNB_USDT" },
      { sym: "TAO", name: "Bittensor", gate: "TAO_USDT" },
      { sym: "PUMP", name: "Pump", gate: "PUMP_USDT" },
      { sym: "LINK", name: "Chainlink", gate: "LINK_USDT" },
      { sym: "LTC", name: "莱特币", gate: "LTC_USDT" },
      { sym: "WLD", name: "Worldcoin", gate: "WLD_USDT" },
      { sym: "AVAX", name: "雪崩", gate: "AVAX_USDT" },
      { sym: "AAVE", name: "Aave", gate: "AAVE_USDT" },
      { sym: "XLM", name: "Stellar", gate: "XLM_USDT" },
      { sym: "HBAR", name: "Hedera", gate: "HBAR_USDT" },
      { sym: "STRK", name: "Starknet", gate: "STRK_USDT" },
      { sym: "BCH", name: "比特现金", gate: "BCH_USDT" },
      { sym: "ONDO", name: "Ondo", gate: "ONDO_USDT" },
      { sym: "ADA", name: "艾达币", gate: "ADA_USDT" },
      { sym: "TIA", name: "Celestia", gate: "TIA_USDT" },
      { sym: "APT", name: "Aptos", gate: "APT_USDT" },
      { sym: "ENA", name: "Ethena", gate: "ENA_USDT" },
      { sym: "TRUMP", name: "Trump", gate: "TRUMP_USDT" },
      { sym: "OP", name: "Optimism", gate: "OP_USDT" },
      { sym: "TRX", name: "波场", gate: "TRX_USDT" },
      { sym: "ICP", name: "Internet Computer", gate: "ICP_USDT" },
      { sym: "GT", name: "GateToken", gate: "GT_USDT" },
      { sym: "PENGU", name: "Pudgy Penguins", gate: "PENGU_USDT" },
      { sym: "ARB", name: "Arbitrum", gate: "ARB_USDT" },
      { sym: "MOVE", name: "Movement", gate: "MOVE_USDT" },
      { sym: "ETC", name: "以太经典", gate: "ETC_USDT" },
      { sym: "VIRTUAL", name: "Virtuals", gate: "VIRTUAL_USDT" },
      { sym: "ETHFI", name: "ether.fi", gate: "ETHFI_USDT" },
      { sym: "SHIB", name: "柴犬币", gate: "SHIB_USDT" },
    ];
  function a(t) {
    return document.getElementById(t);
  }
  function n(t) {
    return String(null == t ? "" : t).replace(/[&<>"']/g, function (t) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[t];
    });
  }
  function e(t) {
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
  function r(t) {
    return t < 10 ? "0" + t : "" + t;
  }
  function fullTime(t) {
    if (!t) return "--";
    var a = new Date(t);
    return r(a.getMonth() + 1) + "-" + r(a.getDate()) + " " + r(a.getHours()) + ":" + r(a.getMinutes());
  }
  function g2(t) {
    var a = new Date(t);
    return r(a.getHours()) + ":" + r(a.getMinutes()) + ":" + r(a.getSeconds());
  }
  function parseSnapRows(s) {
    var out = [];
    if (!s) return out;
    if (!Array.isArray(s) && Array.isArray(s.r)) {
      var t0 = +s.t0 || 0,
        iv = +s.iv || 0;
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
        } else {
          var t2 = +row.t;
          out.push({ t: t2 < 1e11 ? t2 * 1000 : t2, o: +row.o, h: +row.h, l: +row.l, c: +row.c, v: +row.v || 0 });
        }
      }
    }
    return out;
  }
  function rsiSeries(t, a) {
    a = a || 14;
    var n = new Array(t.length).fill(50);
    if (t.length <= a) return n;
    var e,
      r,
      s = 0,
      i = 0;
    for (e = 1; e <= a; e++) (r = t[e] - t[e - 1]) >= 0 ? (s += r) : (i -= r);
    var o = s / a,
      l = i / a;
    for (n[a] = 0 === l ? 100 : 100 - 100 / (1 + o / l), e = a + 1; e < t.length; e++)
      (o = (o * (a - 1) + ((r = t[e] - t[e - 1]) > 0 ? r : 0)) / a),
        (l = (l * (a - 1) + (r < 0 ? -r : 0)) / a),
        (n[e] = 0 === l ? 100 : 100 - 100 / (1 + o / l));
    return n;
  }
  function atrSeries(t, a) {
    a = a || 14;
    var n = new Array(t.length).fill(0);
    if (t.length < a + 1) return n;
    var e,
      r,
      s,
      i = [];
    for (e = 1; e < t.length; e++)
      (r = t[e]), (s = t[e - 1].c), i.push(Math.max(r.h - r.l, Math.abs(r.h - s), Math.abs(r.l - s)));
    var o = 0;
    for (e = 0; e < a; e++) o += i[e];
    for (o /= a, n[a] = o, e = a; e < i.length; e++) (o = (o * (a - 1) + i[e]) / a), (n[e + 1] = o);
    return n;
  }
  function zAbove(t, a, n) {
    if (a < n) return null;
    var e,
      r = 0;
    for (e = a - n; e < a; e++) r += t[e];
    var s = r / n,
      i = 0;
    for (e = a - n; e < a; e++) i += (t[e] - s) * (t[e] - s);
    var o = Math.sqrt(i / n);
    return (t[a] - s) / (o || 0.001 * t[a]);
  }
  function prep(rows, cfg) {
    var n = rows.length,
      closes = new Array(n),
      i;
    for (i = 0; i < n; i++) closes[i] = +rows[i].c;
    var out = {
      rows: rows,
      closes: closes,
      rsi: rsiSeries(closes, 14),
      atr: atrSeries(rows, 14),
      z: new Array(n).fill(NaN),
      z4: new Array(n).fill(NaN),
      ma20: new Array(n).fill(NaN),
      ma60: new Array(n).fill(NaN),
    };
    var s20 = 0,
      s60 = 0;
    for (i = 0; i < n; i++) {
      s20 += closes[i];
      if (i >= 20) s20 -= closes[i - 20];
      s60 += closes[i];
      if (i >= 60) s60 -= closes[i - 60];
      if (i >= 19) out.ma20[i] = s20 / 20;
      if (i >= 59) out.ma60[i] = s60 / 60;
      if (i >= cfg.bb) out.z[i] = zAbove(closes, i, cfg.bb);
      if (i >= cfg.fast) out.z4[i] = zAbove(closes, i, cfg.fast);
    }
    return out;
  }
  function evalAt(d, i, cfg) {
    if (!d || i < 60 || i >= d.rows.length || !isFinite(d.z[i]) || !isFinite(d.rsi[i]) || !(d.atr[i] > 0)) return null;
    var close = d.closes[i],
      atr = d.atr[i],
      ma20 = d.ma20[i],
      ma60 = d.ma60[i],
      trend = ma20 > ma60 ? 1 : ma20 < ma60 ? -1 : 0,
      atrPct = (atr / close) * 100,
      z = d.z[i],
      z4 = d.z4[i],
      rsi = d.rsi[i],
      dir = 0;
    if (cfg.trendFilter !== false) {
      if (z < -cfg.z && rsi < cfg.rsiLo && z4 < 0 && trend > 0) dir = 1;
      else if (z > cfg.z && rsi > cfg.rsiHi && z4 > 0 && trend < 0) dir = -1;
    } else {
      if (z < -cfg.z && rsi < cfg.rsiLo && z4 < 0) dir = 1;
      else if (z > cfg.z && rsi > cfg.rsiHi && z4 > 0) dir = -1;
    }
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
    var empty = { n: 0, W: 0, L: 0, T: 0, win: 0, avg: 0, trades: [], maxDD: 0, equity: 1 };
    if (!rows || rows.length < Math.max(cfg.bb, 60) + cfg.hold + 2) return empty;
    var d = prep(rows, cfg),
      n = rows.length,
      trades = [],
      W = 0,
      L = 0,
      sum = 0,
      eq = 1,
      peak = 1,
      maxDD = 0;
    for (var v = Math.max(cfg.bb, 60); v < n - cfg.hold - 1; v++) {
      var h = evalAt(d, v, cfg);
      if (!h || !h.dir) continue;
      var entry = rows[v + 1].o,
        A = h.atr,
        dir = h.dir;
      if (!(entry > 0) || !(A > 0)) continue;
      var tpP = cfg.tp * A,
        slP = cfg.sl * A,
        ret = null,
        exitAt = v + cfg.hold,
        hit = "TIME";
      for (var k = v + 1; k <= v + cfg.hold; k++) {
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
      ret -= 2 * cfg.fee;
      sum += ret;
      if (ret > 0) W++; else L++;
      trades.push({ win: ret > 0 ? 1 : 0, ret: ret, ts: rows[v + 1].t, openT: rows[v + 1].t, closeT: rows[exitAt].t, dir: dir, hit: hit });
      eq *= 1 + ret / 100;
      if (eq > peak) peak = eq;
      var dd = ((peak - eq) / peak) * 100;
      if (dd > maxDD) maxDD = dd;
    }
    return { n: trades.length, W: W, L: L, T: 0, win: trades.length ? (W / trades.length) * 100 : 0, avg: trades.length ? sum / trades.length : 0, trades: trades, maxDD: maxDD, equity: eq };
  }
  function backtestAll(data, cfg) {
    cfg = cfg || CFG1H;
    var by = {}, total = { n: 0, W: 0, L: 0, trades: [] };
    FCOINS.forEach(function (c) {
      var rows = data && data.h1 ? data.h1[c.gate] : null;
      if (!rows || rows.length < Math.max(cfg.bb, 60) + cfg.hold + 2) return;
      var r = backtestRows(rows, cfg);
      by[c.sym] = { win: r.win, n: r.n };
      total.n += r.n;
      total.W += r.W;
      total.L += r.L;
      total.trades = total.trades.concat(r.trades);
    });
    total.trades.sort(function (a, b) { return a.ts - b.ts; });
    return {
      n: total.n,
      W: total.W,
      L: total.L,
      T: 0,
      win: total.n ? (total.W / total.n) * 100 : 0,
      avg: total.n ? total.trades.reduce(function (s, x) { return s + x.ret; }, 0) / total.n : 0,
      rollWin: null,
      rollHi: null,
      ten8: null,
      per: by,
      byTF: { 60: total.n },
    };
  }
  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }
  function g(url, timeout, tries) {
    var n = 0,
      maxTries = tries || 3;
    function attempt() {
      n++;
      var ctrl = "undefined" != typeof AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeout || 6e3);
      var opts = { headers: { Accept: "application/json" } };
      if (ctrl) opts.signal = ctrl.signal;
      return fetch(url, opts)
        .then(function (res) {
          clearTimeout(timer);
          if (!res.ok) {
            var e = new Error("HTTP " + res.status);
            var ra = parseFloat(res.headers.get("retry-after"));
            if (isFinite(ra)) e.retryAfter = ra * 1000;
            throw e;
          }
          return res.json();
        })
        .catch(function (err) {
          clearTimeout(timer);
          if (n >= maxTries) throw err;
          return sleep(Math.min(1200, err.retryAfter || 200 * Math.pow(2, n - 1))).then(attempt);
        });
    }
    return attempt();
  }
  function mergeRows(oldRows, newRows) {
    if (!Array.isArray(newRows) || !newRows.length) return oldRows || [];
    var i, map = {};
    for (i = 0; i < (oldRows || []).length; i++) map[oldRows[i].t] = oldRows[i];
    for (i = 0; i < newRows.length; i++) map[newRows[i].t] = newRows[i];
    var keys = Object.keys(map).map(Number).sort(function (a, b) { return a - b; });
    if (keys.length > 180) keys = keys.slice(keys.length - 180);
    return keys.map(function (t) { return map[t]; });
  }
  function cacheData() {
    try {
      var obj = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (!obj || !obj.h1 || !obj.ts || Date.now() - obj.ts > 18e4 || obj.ok < Math.floor(0.8 * FCOINS.length)) return null;
      var now = Date.now(), fresh = 0;
      for (var gate in obj.h1) {
        var rows = obj.h1[gate];
        if (rows && rows.length) {
          var last = rows[rows.length - 1];
          var lt = +last.t < 1e11 ? 1e3 * +last.t : +last.t;
          if (now - lt < 66e5 && now - lt > -3e5) fresh++;
        }
      }
      return fresh >= Math.floor(0.8 * FCOINS.length) ? obj : null;
    } catch (e) {
      return null;
    }
  }
  function snapCache() {
    try {
      var snap = window.CRYPTO_SNAPSHOT;
      if (!snap || !snap.h1) return null;
      var h1 = {}, price = {}, tmap = {}, ok = 0;
      FCOINS.forEach(function (coin) {
        var rows1h = parseSnapRows(snap.h1[coin.gate]);
        if (rows1h.length < 60) return;
        h1[coin.gate] = rows1h;
        var tk = (snap.tickers && snap.tickers[coin.gate]) || {};
        var last = +tk.last || 0;
        if (!last) {
          var dr = snap.daily && snap.daily[coin.gate];
          if (dr && !Array.isArray(dr) && Array.isArray(dr.r) && dr.r.length) last = +dr.r[dr.r.length - 1][3] || 0;
          else if (Array.isArray(dr) && dr.length) {
            var dl = dr[dr.length - 1];
            last = (Array.isArray(dl) ? +dl[3] : +dl.c) || 0;
          }
        }
        if (last > 0) { price[coin.gate] = last; ok++; }
        if (tk && (tk.last || tk.volume_24h || tk.change_percentage)) tmap[coin.gate] = tk;
      });
      return ok ? { h1: h1, price: price, tmap: tmap, ok: ok, ts: snap.ts || Date.now() } : null;
    } catch (e) {
      return null;
    }
  }
  async function fetchFutures(onProgress) {
    var rawH1 = {}, rawDone = 0, base = cacheData(), y = FCOINS.length, T = Date.now();
    if (!base) {
      var sb = snapCache();
      if (sb && sb.ts && Date.now() - sb.ts <= 72e5) base = sb;
    }
    var baseFresh = !!base && !!base.ts && Date.now() - base.ts <= 72e5;
    await (async function (list, limit, work) {
      var res = new Array(list.length), next = 0;
      async function worker() {
        for (; next < list.length;) {
          var idx = next++;
          try { res[idx] = await work(list[idx], idx); } catch (e) { res[idx] = null; }
        }
      }
      var workers = [];
      for (var k = 0; k < Math.min(limit, list.length); k++) workers.push(worker());
      await Promise.all(workers);
    })(FCOINS, 24, async function (coin) {
      try {
        var useBase = !!(baseFresh && base && base.h1 && base.h1[coin.gate]);
        var limit = useBase ? 30 : 120;
        var arr = await g(t + "/candlesticks?contract=" + coin.gate + "&interval=1h&limit=" + limit, 9e3, 2);
        if (Array.isArray(arr) && arr.length) rawH1[coin.gate] = arr;
      } catch (e) {}
      rawDone++;
      if (onProgress) onProgress(rawDone, y);
    });
    var h1 = {}, price = {}, tmap = {}, ok = 0;
    FCOINS.forEach(function (coin) {
      var arr = rawH1[coin.gate];
      if (!Array.isArray(arr) || !arr.length) return;
      var rows = arr.map(function (row) {
        var tt = +row.t;
        return { t: tt < 1e11 ? tt * 1e3 : tt, o: +row.o, h: +row.h, l: +row.l, c: +row.c, v: +row.v };
      });
      var baseRows = base && base.h1 && base.h1[coin.gate];
      if (baseRows && baseRows.length) rows = mergeRows(baseRows, rows);
      if (rows.length < 100) return;
      var lastBar = rows[rows.length - 1];
      var lt = +lastBar.t < 1e11 ? 1e3 * +lastBar.t : +lastBar.t;
      if (!(T - lt < 66e5 && T - lt > -3e5)) return;
      // 最新 1h K 线收盘价即当前价（含正在形成的 K 线），不再额外请求 tickers，减少一半请求
      var px = lastBar.c;
      var vol24 = rows.slice(-24).reduce(function (s, x) { return s + (+x.v || 0); }, 0);
      var prev = rows.length > 24 ? rows[rows.length - 25].c : rows[0].c;
      var chg24 = prev > 0 ? ((lastBar.c - prev) / prev) * 100 : 0;
      var tkRow = {
        contract: coin.gate,
        last: String(px),
        volume_24h: String(vol24),
        change_percentage: String(chg24),
        funding_rate_indicative: "0",
      };
      if (px > 0 && lastBar.c > 0 && Math.abs(px - lastBar.c) / lastBar.c < 0.02) {
        h1[coin.gate] = rows;
        price[coin.gate] = px;
        tmap[coin.gate] = tkRow;
        ok++;
      }
    });
    return { h1: h1, price: price, tmap: tmap, ok: ok, ts: Date.now() };
  }
  function d(data) {
    var out = {
      recs: [],
      watch: [],
      bt: MODEL_STATS,
      ts: (data && data.ts) || 0,
      ok: (data && data.ok) || 0,
      suspended: [],
      stale: false,
    };
    if (!data || !data.h1) { out.stale = true; return out; }
    if (!data.ts || Date.now() - data.ts > 2 * 3600e3) { out.stale = true; return out; }
    var recs = [], watch = [];
    FCOINS.forEach(function (coin) {
      var rows = data.h1[coin.gate];
      if (!rows || rows.length < 100) return;
      var idx = rows.length - 2,
        h = signalAt(rows, idx, CFG1H);
      if (!h || !isFinite(h.rsi)) return;
      var nowPx = +(data.price && data.price[coin.gate]) || h.close;
      if (!(nowPx > 0)) return;
      var tk = (data.tmap && data.tmap[coin.gate]) || {};
      if (h.dir) {
        // 只做 K 线收盘后 20 分钟内的新信号；过期不追
        var barCloseMs = +rows[idx].t + 3600e3;
        if (Date.now() - barCloseMs > CFG1H.maxSignalAgeMin * 60e3) return;
        // 价格已远离信号 K 线就放弃，不追单
        if (Math.abs(nowPx - h.close) > 1.5 * h.atr) return;
        var stopPct = (CFG1H.sl * h.atr / nowPx) * 100,
          tpPct = (CFG1H.tp * h.atr / nowPx) * 100,
          slPrice = h.dir > 0 ? nowPx - CFG1H.sl * h.atr : nowPx + CFG1H.sl * h.atr,
          tpPrice = h.dir > 0 ? nowPx + CFG1H.tp * h.atr : nowPx - CFG1H.tp * h.atr,
          posPct = Math.max(1, Math.min(100, (CFG1H.riskPct / Math.max(0.2, stopPct)) * 100)),
          extremity = h.dir > 0 ? 50 - h.rsi : h.rsi - 50;
        recs.push({
          sym: coin.sym,
          name: coin.name,
          gate: coin.gate,
          dir: h.dir,
          tf: 60,
          z: +h.z.toFixed(2),
          z4: +h.z4.toFixed(2),
          rsi: +h.rsi.toFixed(1),
          price: nowPx,
          tp: tpPrice,
          sl: slPrice,
          stopPct: +stopPct.toFixed(2),
          tpPct: +tpPct.toFixed(2),
          posPct: +posPct.toFixed(0),
          atr: h.atr,
          atrPct: +h.atrPct.toFixed(2),
          trendUp: h.trend > 0,
          gapPct: +((h.ma20 / h.ma60 - 1) * 100).toFixed(2),
          vol24: +(tk.volume_24h || 0),
          chg24: +(tk.change_percentage || 0),
          barTime: +rows[idx].t + 3600e3,
          holdHs: CFG1H.hold,
          score: extremity,
          coinWin: MODEL_STATS.win,
          coinN: MODEL_STATS.n,
        });
      } else {
        // 临近名单：趋势、ATR、z 方向都对，只差 RSI 再走几个点到极值线
        if (h.atrPct < CFG1H.minAtrPct || h.atrPct > CFG1H.maxAtrPct) return;
        var need = 99,
          ndir = 0;
        if (h.trend > 0 && h.z < 0 && h.z4 < 0 && h.rsi >= CFG1H.rsiLo && h.rsi <= CFG1H.rsiLo + 8) { ndir = 1; need = h.rsi - CFG1H.rsiLo; }
        if (h.trend < 0 && h.z > 0 && h.z4 > 0 && h.rsi <= CFG1H.rsiHi && h.rsi >= CFG1H.rsiHi - 8) { ndir = -1; need = CFG1H.rsiHi - h.rsi; }
        if (ndir && need > 0 && need <= 8) {
          watch.push({
            sym: coin.sym,
            name: coin.name,
            dir: ndir,
            rsi: +h.rsi.toFixed(1),
            z: +h.z.toFixed(2),
            atrPct: +h.atrPct.toFixed(2),
            gap: +need.toFixed(1),
            need: +need.toFixed(1),
            barTime: +rows[idx].t + 3600e3,
          });
        }
      }
    });
    recs.sort(function (a, b) { return b.score - a.score; });
    watch.sort(function (a, b) { return a.need - b.need; });
    out.recs = recs;
    out.watch = watch.slice(0, 6);
    return out;
  }
  var y = { data: null, loading: !1, loadedAt: 0, triedCache: !1, source: "" },
    T = null;
  function v(html, cls) {
    var el = a("fStatus");
    if (el) { el.className = "f-status" + (cls ? " " + cls : ""); el.innerHTML = html; }
  }
  function p(t, idx) {
    var isLong = t.dir > 0;
    var levels =
      '<div class="f-levels"><div><span>开仓参考价</span><b>' + e(t.price) + '</b></div>' +
      '<div><span>到这价就卖</span><b class="cr-up">' + e(t.tp) + ' <small>+' + t.tpPct.toFixed(1) + '%</small></b></div>' +
      '<div><span>到这价就认输</span><b class="cr-down">' + e(t.sl) + ' <small>-' + t.stopPct.toFixed(1) + '%</small></b></div>' +
      '<div><span>建议仓位（1倍）</span><b class="f-lev">≤账户 ' + t.posPct + '%</b></div>' +
      '<div class="f-winrow"><span>模型历史胜率 <b>' + MODEL_STATS.win.toFixed(0) + '%</b></span><span>' + MODEL_STATS.n + ' 笔 / ' + MODEL_STATS.days + ' 天 · 最长持有 <b>' + t.holdHs + ' 小时</b></span></div></div>';
    var note = '<div class="f-note">信号 K 线 ' + fullTime(t.barTime) + ' 收盘 · RSI ' + t.rsi + (isLong ? ' 超卖' : ' 超买') + ' · 1h MA20 ' + (t.trendUp ? '在 MA60 上方' : '在 MA60 下方') + '（' + (t.gapPct >= 0 ? '+' : '') + t.gapPct + '%）· ATR ' + t.atrPct + '%</div>';
    return (
      '<div class="f-card ' + (isLong ? "is-long" : "is-short") + '">' +
        '<div class="f-card-top"><div class="f-sym">' +
          (idx === 0 ? '<span class="f-first">首选</span>' : '<span class="f-idx">备选</span>') +
          '<b class="f-bigcoin">' + n(t.sym) + '</b><span class="f-cn">' + n(t.name) + '</span>' +
          '<span class="f-dir ' + (isLong ? 'long' : 'short') + '">' + (isLong ? '顺势做多 ▲' : '顺势做空 ▼') + '</span>' +
          '<span class="f-tf">1小时顺势单</span>' +
        '</div></div>' + levels + note +
      '</div>'
    );
  }
  function snapData() {
    var snap = snapCache();
    if (!snap) return null;
    var out = d(snap);
    return out ? out : null;
  }
  function renderFutures() {
    var box = a("fRecs");
    if (!box || !y.data) return;
    var e = y.data, r = e.bt;
    var summary =
      '<div class="f-summary">策略：<b>1小时顺势回踩</b>（上升趋势等极端超卖做多 / 下降趋势等极端超买做空）<br>' +
      '样本内回测：<b>' + r.days + '</b> 天、<b>' + r.coins + '</b> 币、<b>' + r.n + '</b> 笔信号，胜率 <b>' + r.win.toFixed(0) + '%</b>，平均 <b>+' + r.avgR.toFixed(2) + 'R</b>，盈利因子 <b>' + r.pf.toFixed(1) + '</b>，最大连亏 <b>' + r.maxLoss + '</b> 笔；按同时最多 2 单、单笔 0.5% 风险执行：17 笔，胜率 82%，83 天账户约 <b>+4.0%</b>，最大回撤约 0.5%。<br>' +
      '<span class="f-susp">样本少且参数在同一段样本内筛选，属于样本内统计，不代表未来胜率；单笔亏损随时可能发生。</span></div>' +
      '<div class="f-risk"><b>风控硬规则：</b>单笔止损金额 ≤ 账户 <b>0.5%</b>；同时最多 <b>' + r.maxPos + '</b> 单；到止损价无条件认输，最长持有 <b>' + r.hold + '</b> 小时；只做 K 线收盘后 20 分钟内的新信号，过期或价格已远离信号价就不追。首单也按此执行。</div>';
    if (e.stale) {
      box.innerHTML = summary + '<div class="f-empty"><b class="f-empty-title">行情快照已过期，暂不出单</b><br>正在刷新实时 1 小时 K 线；刷新完成前不显示任何开单信号，避免拿旧信号下单。<br><span class="f-empty-mini">数据时间：' + fullTime(e.ts) + ' · 非投资建议</span></div>';
      return;
    }
    if (e.recs.length) {
      box.innerHTML = summary + e.recs.slice(0, r.maxPos).map(p).join("");
      return;
    }
    var w = e.watch && e.watch[0];
    box.innerHTML = summary +
      '<div class="f-empty"><b class="f-empty-title">当前无到点信号</b><br>这是模型按规则过滤后的正常结果，不是行情加载失败。没有满足「趋势 + 极端超卖/超买 + 合适波动」的币，就空仓等待，不硬开单；页面每 60 秒自动重新检查。' +
      (w ? '<br><span class="f-soon">临近信号：<b>' + n(w.sym) + '</b> ' + (w.dir > 0 ? '关注做多 ▲' : '关注做空 ▼') + '，RSI ' + w.rsi + '，还差 <b>' + w.need + '</b> 点到' + (w.dir > 0 ? '超卖线 22' : '超买线 78') + '</span>' : '') +
      '<br><span class="f-empty-mini">模型数据时间：' + fullTime(e.ts) + ' · 非投资建议</span></div>';
  }
  function S() {
    return T || (T = (async function () {
      try {
        v('<span class="cr-dot cr-dot-load"></span>' + (y.data ? "当前显示 " + fullTime(y.data.ts) + " 数据 · 正在刷新实时行情…" : "正在拉取实时合约行情…"));
        var data = await fetchFutures(function (done, total) {
          v('<span class="cr-dot cr-dot-load"></span>' + (y.data ? "当前显示 " + fullTime(y.data.ts) + " 数据 · 实时刷新中 " : "正在拉取合约行情 ") + done + "/" + total + "…");
        });
        if (!data.ok) throw new Error("合约行情源暂不可达");
        var out = d(data);
        y.data = out;
        y.loadedAt = out.ts || Date.now();
        y.source = "live";
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: data.ts, ok: data.ok, h1: data.h1, price: data.price, tmap: data.tmap }));
        } catch (e) {}
        renderFutures();
        v('<span class="cr-dot cr-dot-ok"></span>实时已更新 ' + g2(y.loadedAt) + " · 覆盖 " + out.ok + "/" + FCOINS.length + " 个合约 · 1小时K线 · 每 60 秒自动检查", "ok");
      } catch (err) {
        var msg = (err && err.message) || "网络错误";
        v('<span class="cr-dot cr-dot-err"></span>实时刷新失败：' + n(msg) + (y.data ? " · 当前显示 " + fullTime(y.data.ts) + " 的" + (y.source === "snapshot" ? "快照" : y.source === "cache" ? "缓存" : "上次数据") : " · 稍后自动再试"), "err");
      }
    })().finally(function () { T = null; }));
  }
  function D() {
    var panel = a("panel-crypto");
    if (panel && !panel.classList.contains("hidden")) {
      if (!y.data && !y.triedCache) {
        y.triedCache = !0;
        var cached = null;
        try {
          var c = cacheData();
          cached = c ? d(c) : null;
        } catch (e) { cached = null; }
        var fromSnap = false;
        if (!cached) {
          cached = snapData();
          fromSnap = !!cached;
        }
        if (cached) {
          y.data = cached;
          y.loadedAt = cached.ts || Date.now();
          y.source = fromSnap ? "snapshot" : "cache";
          renderFutures();
          v('<span class="cr-dot cr-dot-load"></span>' + (fromSnap ? "已秒载内置快照" : "已载入本地缓存") + " · 数据时间 " + fullTime(cached.ts) + (cached.stale ? "（已过期，暂不出单）" : "") + " · 正在后台更新实时行情…");
          S();
        }
      }
      (!y.data || Date.now() - y.loadedAt > 6e4) && S();
    }
  }
  function initFUI() {
    var btn = a("fRefresh");
    if (btn) btn.onclick = function () { S(); };
    window.addEventListener("crypto:unlock", function () { setTimeout(D, 80); });
    var panel = a("panel-crypto");
    if (panel && !panel.classList.contains("hidden")) setTimeout(D, 120);
    setInterval(function () {
      var el = a("panel-crypto");
      if (el && !el.classList.contains("hidden") && "visible" === document.visibilityState && Date.now() - y.loadedAt >= 6e4) D();
    }, 15e3);
  }
  if ("undefined" != typeof module && module.exports) {
    module.exports = {
      CFG: CFG,
      CFG1H: CFG1H,
      FCOINS: FCOINS,
      MODEL_STATS: MODEL_STATS,
      rsiSeries: rsiSeries,
      atrSeries: atrSeries,
      zAbove: zAbove,
      signalAt: signalAt,
      backtestRows: backtestRows,
      backtestAll: backtestAll,
      buildRecs: d,
      fetchFutures: fetchFutures,
    };
  } else if ("loading" === document.readyState) document.addEventListener("DOMContentLoaded", initFUI);
  else initFUI();
})();
