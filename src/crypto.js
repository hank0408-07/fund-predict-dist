!(function () {
  "use strict";
  var t = "CRYPTO_PRED_CACHE_V6",
    _SNAP = typeof window !== "undefined" ? window.CRYPTO_SNAPSHOT : null,
    _LEGACY = "BTC,ETH,ZEC,SOL,XRP,HYPE,NEAR,UNI,DOGE,SUI,PEPE,BNB,TAO,PUMP,LINK,LTC,WLD,AVAX,AAVE,XLM,HBAR,STRK,BCH,ONDO,ADA,TIA,APT,ENA,TRUMP,OP,TRX,ICP,GT,PENGU,ARB,MOVE,ETC,VIRTUAL,ETHFI,SHIB".split(","),
    COINS = (_SNAP && Array.isArray(_SNAP.coins) && _SNAP.coins.length
      ? _SNAP.coins
      : _LEGACY.map(function (sym) { return { sym: sym, name: "", gate: sym + "_USDT" }; })
    ).map(function (c) {
      return { sym: c.sym, name: c.name || "", pair: c.sym + "USDT", gate: c.gate || c.sym + "_USDT", src: c.src || "" };
    });
  function a(t) {
    return document.getElementById(t);
  }
  function e(t) {
    return String(null == t ? "" : t).replace(/[&<>"']/g, function (t) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[t];
    });
  }
  function r(t, a, e) {
    return t < a ? a : t > e ? e : t;
  }
  function n(t) {
    if (!t.length) return 0;
    for (var a = 0, e = 0; e < t.length; e++) a += t[e];
    return a / t.length;
  }
  function i(t, a) {
    if (!t || t.length < a) return null;
    for (var e = 0, r = t.length - a; r < t.length; r++) e += t[r];
    return e / a;
  }
  function s(t, a) {
    var e = 2 / (a + 1),
      r = [],
      n = t[0];
    r[0] = n;
    for (var i = 1; i < t.length; i++) (n = t[i] * e + n * (1 - e)), (r[i] = n);
    return r;
  }
  function c(t, a) {
    for (
      var e = new Array(t.length).fill(null), r = 0, n = 0;
      n < t.length;
      n++
    )
      (r += t[n]), n >= a && (r -= t[n - a]), n >= a - 1 && (e[n] = r / a);
    return e;
  }
  function analyzeCoin(t, a, ticker) {
    for (
      var e = a.length,
        c = a.map(function (t) {
          return t.c;
        }),
        o = a.map(function (t) {
          return t.h;
        }),
        l = a.map(function (t) {
          return t.l;
        }),
        m = a.map(function (t) {
          return t.v;
        }),
        u = c[e - 1],
        dk = null == ticker ? NaN : +ticker.change_percentage,
        d = isFinite(dk) ? dk : 100 * (u / c[e - 2] - 1),
        p = e > 7 ? 100 * (u / c[e - 8] - 1) : 0,
        T = e > 30 ? 100 * (u / c[e - 31] - 1) : p,
        g = i(c, 5),
        h = i(c, 10),
        f = i(c, 20),
        S = i(c, 30),
        v = i(c, 60),
        D = (function (t, a) {
          if (t.length <= a) return 50;
          var e,
            r,
            n = 0,
            i = 0;
          for (e = 1; e <= a; e++)
            (r = t[e] - t[e - 1]) >= 0 ? (n += r) : (i -= r);
          var s = n / a,
            c = i / a;
          for (e = a + 1; e < t.length; e++)
            (s = (s * (a - 1) + ((r = t[e] - t[e - 1]) > 0 ? r : 0)) / a),
              (c = (c * (a - 1) + (r < 0 ? -r : 0)) / a);
          return 0 === c ? 100 : 100 - 100 / (1 + s / c);
        })(c, 14),
        U = (function (t) {
          var a = s(t, 12),
            e = s(t, 26),
            r = t.map(function (t, r) {
              return a[r] - e[r];
            }),
            n = s(r, 9),
            i = t.length - 1;
          return {
            dif: r[i],
            dea: n[i],
            hist: 2 * (r[i] - n[i]),
            prevHist: 2 * (r[i - 1] - n[i - 1]),
          };
        })(c),
        y = (function (t) {
          for (var a = 50, e = 50, r = 50, n = 50, i = 8; i < t.length; i++) {
            for (var s = -1 / 0, c = 1 / 0, o = i - 8; o <= i; o++)
              t[o].h > s && (s = t[o].h), t[o].l < c && (c = t[o].l);
            (n = a),
              (r =
                3 *
                  (a =
                    (2 / 3) * a +
                    (s > c ? ((t[i].c - c) / (s - c)) * 100 : 50) / 3) -
                2 * (e = (2 / 3) * e + a / 3));
          }
          return { k: a, d: e, j: r, prevK: n, prevD: 50 };
        })(a),
        A = (function (t, a, e) {
          if (t.length < a)
            return { mid: null, upper: null, lower: null, pctB: 0.5 };
          var r = t.slice(-a),
            i = n(r),
            s = n(
              r.map(function (t) {
                return (t - i) * (t - i);
              }),
            ),
            c = Math.sqrt(s),
            o = i + e * c,
            l = i - e * c,
            m = t[t.length - 1];
          return {
            mid: i,
            upper: o,
            lower: l,
            pctB: o > l ? (m - l) / (o - l) : 0.5,
          };
        })(c, 20, 2),
        b = (function (t, a) {
          if (t.length < a + 1) return 0;
          for (var e = [], r = 1; r < t.length; r++) {
            var i = t[r],
              s = t[r - 1].c;
            e.push(Math.max(i.h - i.l, Math.abs(i.h - s), Math.abs(i.l - s)));
          }
          var c = n(e.slice(0, a));
          for (r = a; r < e.length; r++) c = (c * (a - 1) + e[r]) / a;
          return (c / t[t.length - 1].c) * 100;
        })(a, 14),
        RV = (function (rows) {
          if (rows.length < 16) return 0;
          var rets = [];
          for (var ii = rows.length - 14; ii < rows.length; ii++) {
            if (rows[ii - 1] && rows[ii - 1].c > 0) rets.push(rows[ii].c / rows[ii - 1].c - 1);
          }
          if (rets.length < 5) return 0;
          var mean = n(rets);
          return Math.sqrt(n(rets.map(function (x) { return (x - mean) * (x - mean); })));
        })(a),
        E = n(m.slice(-5)),
        M = n(m.slice(-25, -5)),
        _ = M > 0 ? E / M : 1,
        L = 0,
        I = e - 1;
      I > 0 && c[I] > c[I - 1];
      I--
    )
      L++;
    var O,
      k = f ? 100 * (u / f - 1) : 0,
      C = Math.max.apply(null, o.slice(-90)),
      P = Math.min.apply(null, l.slice(-20)),
      w = Math.max.apply(null, o.slice(-20)),
      x = C > 0 ? 100 * (u / C - 1) : 0,
      R = r(k / 8, -1, 1),
      B = f && v ? r((f / v - 1) / 0.12, -1, 1) : R,
      F = (U.hist / u) * 100,
      H = (U.prevHist / u) * 100,
      N = 0.7 * r(F / 1.2, -1, 1) + 0.3 * r((F - H) / 0.35, -1, 1),
      G = r((D - 50) / 22, -1, 1);
    if (D > 70) {
      var V = r((D - 70) / 15, 0, 1);
      G = G * (1 - 0.75 * V) - 0.5 * V;
    } else if (D < 30) {
      var K = r((30 - D) / 15, 0, 1);
      G = G * (1 - 0.5 * K) + 0.4 * K;
    }
    O =
      y.j > 100
        ? -r((y.j - 100) / 30, 0, 1)
        : y.j < 0
          ? r(-y.j / 25, 0, 1)
          : r((y.j - 50) / 40, -1, 1);
    var W,
      j = A.pctB;
    W =
      j > 1
        ? -r(2.5 * (j - 1), 0, 1)
        : j < 0
          ? r(2.5 * -j, 0, 1)
          : r(1.4 * (j - 0.5), -1, 1);
    var Y = "中性",
      X = "flat",
      q = 50,
      $ =
        1.1 * Math.max(0, p) +
        2.2 * L +
        1.6 * Math.max(0, k) +
        1.2 * Math.max(0, D - 65) +
        30 * Math.max(0, A.pctB - 0.9),
      z =
        ($ = Math.round(r($, 0, 100))) >= 45 ? "high" : $ >= 25 ? "mid" : "low";
    var Q = [];
    return (
      f &&
        (u >= f
          ? Q.push(
              "价格站上 MA20（+" +
                k.toFixed(1) +
                "%），" +
                (v && f > v
                  ? "短期偏多且 MA20 在 MA60 上方，中期趋势向上"
                  : "短期转强，但 MA20 仍在 MA60 下方，中期仍受压"),
            )
          : Q.push(
              "价格位于 MA20 下方（" + k.toFixed(1) + "%），短期趋势偏弱",
            )),
      Q.push(
        "MACD：DIF " +
          (U.dif >= U.dea
            ? "在 DEA 上方（金叉状态）"
            : "在 DEA 下方（死叉状态）") +
          "，柱体" +
          (F > H ? "放大" : "收窄"),
      ),
      Q.push(
        "RSI(14) = " +
          D.toFixed(1) +
          "，" +
          (D >= 70
            ? "进入超买区，追高风险大"
            : D <= 30
              ? "进入超卖区，存在反弹修复需求"
              : D >= 55
                ? "中性偏强"
                : D <= 45
                  ? "中性偏弱"
                  : "中性"),
      ),
      Q.push(
        "量能：近5日均量 / 前20日均量 = " +
          _.toFixed(2) +
          "（" +
          (_ > 1.2 ? "明显放量" : _ < 0.8 ? "缩量" : "量能平稳") +
          "），ATR 日波幅 " +
          b.toFixed(2) +
          "%",
      ),
      Q.push(
        "近7日 " +
          (p >= 0 ? "+" : "") +
          p.toFixed(1) +
          "%，连涨 " +
          L +
          " 天，距90日高点 " +
          x.toFixed(1) +
          "% → 回调风险" +
          { high: "高", mid: "中", low: "低" }[z],
      ),
      {
        sym: t.sym,
        name: t.name,
        price: u,
        chg24: d,
        chg7: p,
        chg30: T,
        ma5: g,
        ma10: h,
        ma20: f,
        ma30: S,
        ma60: v,
        rsi14: D,
        macd: U,
        kdj: y,
        bb: A,
        atrPct: b,
        volRatio: _,
        streak: L,
        dev20: k,
        dd: x,
        high90: C,
        low20: P,
        high20: w,
        risk: $,
        riskLevel: z,
        vol14: RV,
        volQuote: null == ticker ? 0 : +ticker.volume_24h_quote || 0,
        scoreParts: {
          vol: RV,
          dd: x / 100,
          maGap: f && v ? f / v - 1 : 0,
          ma60dev: v ? u / v - 1 : 0,
          rsi: D,
        },
        prob: q,
        advice: Y,
        aCls: X,
        spark: c.slice(-30),
        rows: a,
        reasons: Q,
      }
    );
  }
  function finalizeScores(models) {
    if (!models || !models.length) return models;
    function zarr(key) {
      var vals = models.map(function (m) {
        var v = m.scoreParts && m.scoreParts[key];
        return isFinite(v) ? v : 0;
      });
      var mean = n(vals),
        sd = Math.sqrt(n(vals.map(function (x) { return (x - mean) * (x - mean); }))) || 1e-9;
      return vals.map(function (x) { return (x - mean) / sd; });
    }
    var zv = zarr("vol"), zd = zarr("dd"), zg = zarr("maGap"), zm = zarr("ma60dev"), zr = zarr("rsi");
    models.forEach(function (m, i) {
      var raw = -0.5 * zv[i] + 0.25 * zd[i] + 0.15 * zg[i] + 0.1 * zm[i] - 0.05 * zr[i],
        score = Math.round(r(50 + 16 * raw, 2, 98));
      m.alphaZ = +raw.toFixed(2);
      m.prob = score;
      if (score >= 65) {
        m.advice = m.riskLevel === "high" ? "相对强势·防回调" : "相对强势";
        m.aCls = "up";
      } else if (score >= 55) {
        m.advice = m.riskLevel === "high" ? "偏强·防回调" : "相对偏强";
        m.aCls = "up";
      } else if (score >= 45) {
        m.advice = "中性";
        m.aCls = "flat";
      } else if (score >= 35) {
        m.advice = "相对偏弱";
        m.aCls = "down";
      } else {
        m.advice = "相对弱势";
        m.aCls = "down";
      }
    });
    return models;
  }
  function marketSentiment(t) {
    var a = 0,
      e = 0,
      n = 0,
      i = 0;
    t.forEach(function (t) {
      t.chg24 > 0 && a++,
        t.ma20 && t.price > t.ma20 && e++,
        (n += t.rsi14),
        (i += t.prob);
    });
    var s = t.length || 1,
      c = (a / s) * 100,
      o = (e / s) * 100,
      l = n / s,
      m = i / s,
      u = Math.round(r(0.3 * c + 0.25 * o + 0.2 * l + 0.25 * m, 0, 100));
    return {
      val: u,
      label:
        u < 20
          ? "极度恐慌"
          : u < 40
            ? "恐慌"
            : u < 60
              ? "中性"
              : u < 80
                ? "贪婪"
                : "极度贪婪",
      up: a,
      total: t.length,
      avgScore: Math.round(m), avgProb: Math.round(m),
      avgRsi: l,
    };
  }
  var GATE_BASE = "https://api.gateio.ws/api/v4/futures/usdt",
    GATE_TICKERS = GATE_BASE + "/tickers",
    MAX_CONC = 4;
  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }
  function fetchJson(url, timeout) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeout || 7000);
    var opts = { cache: "no-store", headers: { Accept: "application/json" } };
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts).then(function (res) {
      if (!res.ok) {
        var e = new Error("HTTP " + res.status);
        e.status = res.status;
        var ra = parseFloat(res.headers.get("retry-after"));
        if (isFinite(ra)) e.retryAfter = ra * 1000;
        throw e;
      }
      return res.json();
    }).finally(function () { clearTimeout(timer); });
  }
  async function requestWithRetry(url, timeout) {
    var lastErr;
    for (var i = 0; i < 2; i++) {
      try { return await fetchJson(url, timeout); }
      catch (err) {
        lastErr = err;
        if (i < 1) await sleep(Math.min(1200, err.retryAfter || 250));
      }
    }
    throw lastErr;
  }
  var _tickerPromise = null,
    _tickerMap = null,
    _tickerAt = 0,
    TICKER_LS = "CRYPTO_TICKERS_LAST_V2";
  function slimTickers(map) {
    var slim = {};
    Object.keys(map || {}).forEach(function (k) {
      var x = map[k];
      if (!x) return;
      slim[k] = { contract: k, last: x.last, change_percentage: x.change_percentage, volume_24h_quote: x.volume_24h_quote, volume_24h_base: x.volume_24h_base, high_24h: x.high_24h, low_24h: x.low_24h };
    });
    return slim;
  }
  function saveTickerCache(map) {
    try { localStorage.setItem(TICKER_LS, JSON.stringify({ ts: Date.now(), map: slimTickers(map) })); } catch (e) {}
  }
  function loadTickerCache() {
    try {
      var j = JSON.parse(localStorage.getItem(TICKER_LS) || "null");
      if (j && j.map && j.ts && Date.now() - j.ts < 30 * 60e3) return j;
    } catch (e) {}
    return null;
  }
  function fetchTickers() {
    if (_tickerMap && Date.now() - _tickerAt < 15000) return Promise.resolve(_tickerMap);
    if (_tickerPromise) return _tickerPromise;
    function accept(map) {
      if (!map || !Object.keys(map).length) throw new Error("empty tickers");
      _tickerMap = map;
      _tickerAt = Date.now();
      saveTickerCache(map);
      try { if (typeof window !== "undefined") window.CRYPTO_TICKER_MAP = { ts: _tickerAt, map: map }; } catch (e) {}
      return map;
    }
    // 主源：Gate 永续 tickers
    function fromGate() {
      return requestWithRetry(GATE_TICKERS, 12000).then(function (list) {
        if (!Array.isArray(list)) throw new Error("bad tickers");
        var map = {};
        list.forEach(function (x) { if (x && x.contract) map[x.contract] = x; });
        return accept(map);
      });
    }
    // 备用源 1：Binance U 本位永续 24h tickers（手机网络 Gate 偶发超时/被拦时兜底）
    function fromBinance() {
      return fetchJson("https://fapi.binance.com/fapi/v1/tickers", 12000).then(function (list) {
        if (!Array.isArray(list) || !list.length) throw new Error("bad binance tickers");
        var bySym = {};
        list.forEach(function (x) { if (x && x.symbol) bySym[x.symbol] = x; });
        var map = {};
        COINS.forEach(function (c) {
          var x = bySym[c.sym + "USDT"];
          if (!x || !(+x.lastPrice > 0)) return;
          map[c.gate] = { contract: c.gate, last: x.lastPrice, change_percentage: x.priceChangePercent, volume_24h_quote: x.quoteVolume, volume_24h_base: x.volume, high_24h: x.highPrice, low_24h: x.lowPrice };
        });
        return accept(map);
      });
    }
    // 备用源 2：OKX 永续 tickers
    function fromOkx() {
      return fetchJson("https://www.okx.com/api/v5/market/tickers?instType=SWAP", 12000).then(function (r) {
        var list = r && r.data;
        if (!Array.isArray(list) || !list.length) throw new Error("bad okx tickers");
        var byId = {};
        list.forEach(function (x) { if (x && x.instId) byId[x.instId] = x; });
        var map = {};
        COINS.forEach(function (c) {
          var x = byId[c.sym + "-USDT-SWAP"];
          if (!x || !(+x.last > 0)) return;
          var op = +x.open24h || 0;
          map[c.gate] = { contract: c.gate, last: x.last, change_percentage: op > 0 ? (((+x.last / op - 1) * 100).toFixed(2)) : 0, volume_24h_quote: x.volCcy24h, volume_24h_base: x.vol24h, high_24h: x.high24h, low_24h: x.low24h };
        });
        return accept(map);
      });
    }
    _tickerPromise = fromGate().catch(function (e1) {
      return fromBinance().catch(function () {
        return fromOkx().catch(function () { throw e1; });
      });
    }).finally(function () { _tickerPromise = null; });
    return _tickerPromise;
  }
  if (typeof window !== "undefined") {
    window.CRYPTO_GET_TICKERS = function () { return fetchTickers(); };
  }
  function fetchGateFutures(t) {
    if (t.src === "okx") {
      return requestWithRetry("https://www.okx.com/api/v5/market/candles?instId=" + encodeURIComponent(t.sym + "-USDT-SWAP") + "&bar=1D&limit=160", 15000).then(function (r) {
        var list = r && r.data;
        if (!Array.isArray(list) || list.length < 60) throw new Error("bad futures candles");
        return list.map(function (x) { return { t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] }; }).filter(function (x) { return isFinite(x.c) && x.c > 0; }).sort(function (a, b) { return a.t - b.t; });
      });
    }
    if (t.src === "bnb") {
      return requestWithRetry("https://fapi.binance.com/fapi/v1/klines?symbol=" + encodeURIComponent(t.pair) + "&interval=1d&limit=120", 15000).then(function (list) {
        if (!Array.isArray(list) || list.length < 60) throw new Error("bad futures candles");
        return list.map(function (x) { return { t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] }; }).filter(function (x) { return isFinite(x.c) && x.c > 0; }).sort(function (a, b) { return a.t - b.t; });
      });
    }
    return requestWithRetry(
      GATE_BASE + "/candlesticks?contract=" + encodeURIComponent(t.gate) + "&interval=1d&limit=120",
      15000
    ).then(function (list) {
      if (!Array.isArray(list) || list.length < 60) throw new Error("bad futures candles");
      return list.map(function (x) {
        var tt = +x.t;
        return { t: tt < 1e11 ? tt * 1000 : tt, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v };
      }).filter(function (x) { return isFinite(x.c) && x.c > 0; }).sort(function (a, b) { return a.t - b.t; });
    });
  }
  async function fetchAll(progress) {
    var arr = new Array(COINS.length).fill(null), idx = 0, done = 0, ok = 0;
    async function worker() {
      while (idx < COINS.length) {
        var i = idx++;
        var coin = COINS[i], rows = null;
        try { rows = await fetchGateFutures(coin); } catch (e) {}
        if (rows && rows.length >= 60) { arr[i] = { coin: coin, rows: rows, src: "gate_futures" }; ok++; }
        done++;
        if (progress) progress(done, COINS.length);
      }
    }
    var ws = [];
    for (var w = 0; w < Math.min(MAX_CONC, COINS.length); w++) ws.push(worker());
    await Promise.all(ws);
    return { list: arr.filter(Boolean), binanceOk: 0, gateOk: ok };
  }
  if ("undefined" != typeof module && module.exports)
    module.exports = {
      analyzeCoin: analyzeCoin,
      finalizeScores: finalizeScores,
      marketSentiment: marketSentiment,
      COINS: COINS,
      fetchAll: fetchAll,
      fetchGateFutures: fetchGateFutures,
      fetchTickers: fetchTickers,
      GATE_BASE: GATE_BASE,
    };
  else {
    var l = {
        models: [],
        sort: "prob",
        loadedAt: 0,
        source: "",
        cacheTried: !1,
        rawRows: null,
        tickerMap: null,
        lastTickerAt: 0,
      },
      m = null;
    "loading" === document.readyState
      ? document.addEventListener("DOMContentLoaded", A)
      : A();
  }
  function u(t) {
    return null != t && isFinite(t)
      ? t >= 1e3
        ? "$" +
          t.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })
        : t >= 1
          ? "$" + t.toFixed(t >= 100 ? 2 : t >= 10 ? 3 : 4)
          : t >= 0.01
            ? "$" + t.toFixed(4)
            : "$" + t.toPrecision(4)
      : "--";
  }
  function d(t) {
    return t >= 1e3
      ? t.toLocaleString("en-US", { maximumFractionDigits: 0 })
      : t >= 10
        ? t.toFixed(2)
        : t >= 1
          ? t.toFixed(3)
          : t.toPrecision(2);
  }
  function p(t) {
    return (t >= 0 ? "+" : "") + Number(t).toFixed(2) + "%";
  }
  function T(t) {
    return t < 10 ? "0" + t : "" + t;
  }
  function g(t) {
    var a = new Date(t);
    return T(a.getHours()) + ":" + T(a.getMinutes()) + ":" + T(a.getSeconds());
  }
  function fullTime(t) {
    if (!t) return "--";
    var a = new Date(t);
    return T(a.getMonth() + 1) + "-" + T(a.getDate()) + " " + T(a.getHours()) + ":" + T(a.getMinutes());
  }
  function parseSnapSeries(s) {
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
        var r = s[j];
        if (Array.isArray(r)) {
          var tt = +r[0];
          out.push({ t: tt < 1e11 ? tt * 1000 : tt, o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] || 0 });
        } else {
          var t2 = +r.t;
          out.push({ t: t2 < 1e11 ? t2 * 1000 : t2, o: +r.o, h: +r.h, l: +r.l, c: +r.c, v: +r.v || 0 });
        }
      }
    }
    return out;
  }
  function h(t) {
    return t >= 70
      ? "#ff5e7e"
      : t >= 60
        ? "#ffa45c"
        : t >= 50
          ? "#f0d264"
          : t >= 40
            ? "#9bb0d8"
            : "#4dd4ac";
  }
  function f() {
    var t = a("crList");
    if (t) {
      var r,
        n =
          ((r = l.models.slice()),
          "prob" === l.sort
            ? r.sort(function (t, a) {
                return a.prob - t.prob;
              })
            : "chg24" === l.sort
              ? r.sort(function (t, a) {
                  return a.chg24 - t.chg24;
                })
              : "chg7" === l.sort
                ? r.sort(function (t, a) {
                    return a.chg7 - t.chg7;
                  })
                : "risk" === l.sort &&
                  r.sort(function (t, a) {
                    return a.risk - t.risk;
                  }),
          r);
      if (n.length) {
        var i = "";
        n.forEach(function (t, a) {
          var r =
            "high" === t.riskLevel
              ? '<span class="cr-risk-hi">大回调预警</span>'
              : "mid" === t.riskLevel
                ? '<span class="cr-risk-mid">回调风险中等</span>'
                : "";
          i +=
            '<div class="cr-item" data-sym="' +
            e(t.sym) +
            '"><div class="cr-rank">' +
            (a + 1) +
            '</div><div class="cr-main"><div class="cr-name">' +
            e(t.sym) +
            '<span class="cr-cn">' +
            e(t.name) +
            '</span><span class="cr-tag cr-tag-' +
            t.aCls +
            '">' +
            e(t.advice) +
            '</span></div><div class="cr-sub">' +
            u(t.price) +
            ' · 24h <b class="' +
            (t.chg24 >= 0 ? "cr-up" : "cr-down") +
            '">' +
            p(t.chg24) +
            '</b> · 7d <b class="' +
            (t.chg7 >= 0 ? "cr-up" : "cr-down") +
            '">' +
            p(t.chg7) +
            "</b> " +
            r +
            '</div></div><canvas class="cr-spark" width="110" height="34" data-spark="' +
            e(t.sym) +
            '"></canvas><div class="cr-right"><div class="cr-prob" style="color:' +
            h(t.prob) +
            '">' +
            t.prob +
            '</div><div class="cr-plab">7日相对强度</div></div></div>';
        }),
          (t.innerHTML = i),
          t.querySelectorAll("canvas[data-spark]").forEach(function (t) {
            var a = t.getAttribute("data-spark"),
              e = l.models.filter(function (t) {
                return t.sym === a;
              })[0];
            e &&
              (function (t, a) {
                if (t && a && !(a.length < 2)) {
                  var e = t.width,
                    r = t.height,
                    n = t.getContext("2d");
                  n.clearRect(0, 0, e, r);
                  var i = Math.min.apply(null, a),
                    s = Math.max.apply(null, a),
                    c = s - i || 0.01 * s || 1,
                    o = function (t) {
                      return 2 + (t * (e - 4)) / (a.length - 1);
                    },
                    l = function (t) {
                      return r - 3 - ((t - i) / c) * (r - 6);
                    },
                    m = a[a.length - 1] >= a[0],
                    u = m ? "#ff5e7e" : "#4dd4ac";
                  n.beginPath(),
                    a.forEach(function (t, a) {
                      a ? n.lineTo(o(a), l(t)) : n.moveTo(o(a), l(t));
                    }),
                    n.lineTo(o(a.length - 1), r),
                    n.lineTo(o(0), r),
                    n.closePath();
                  var d = n.createLinearGradient(0, 0, 0, r);
                  d.addColorStop(
                    0,
                    m ? "rgba(255,94,126,.30)" : "rgba(77,212,172,.30)",
                  ),
                    d.addColorStop(1, "rgba(0,0,0,0)"),
                    (n.fillStyle = d),
                    n.fill(),
                    n.beginPath(),
                    a.forEach(function (t, a) {
                      a ? n.lineTo(o(a), l(t)) : n.moveTo(o(a), l(t));
                    }),
                    (n.strokeStyle = u),
                    (n.lineWidth = 1.5),
                    n.stroke();
                }
              })(t, e.spark);
          });
      } else t.innerHTML = '<div class="cr-empty">暂无行情数据</div>';
    }
  }
  function S() {
    !(function () {
      var t = l.models;
      if (t.length) {
        var e = 0,
          r = 0,
          n = 0,
          i = 0;
        t.forEach(function (t) {
          t.prob >= 60 && e++,
            t.prob <= 40 && r++,
            "high" === t.riskLevel && n++,
            (i += t.prob);
        });
        var full = t.length === COINS.length,
          covPct = Math.round((t.length / COINS.length) * 100),
          cv = a("crCover");
        (a("crUp").textContent = e),
          (a("crDown").textContent = r),
          (a("crWarn").textContent = n),
          (a("crAvg").textContent = covPct + "/100");
        var lab = a("crAvgLab");
        lab && (lab.textContent = "强度统计拉满度（" + t.length + "/" + COINS.length + "）");
        cv &&
          ((cv.className = "cr-cover" + (full ? " is-full" : "")),
          (cv.innerHTML = full
            ? '✅ 强度统计已拉满：<b>' + t.length + "/" + COINS.length + "</b> 个合约全部有实时价与模型评分（拉满度 100/100）· 平均相对技术强度 " + Math.round(i / t.length) + "/100（横截面均分 50=币池中位）· 更新 " + g(l.loadedAt)
            : "⚠ 未拉满：仅 <b>" + t.length + "/" + COINS.length + "</b> 个合约有实时价与模型评分（拉满度 " + covPct + "/100，缺 " + (COINS.length - t.length) + " 个，数据不全不显示拉满）"));
        var s = marketSentiment(t);
        (a("crEmoVal").textContent = s.label + " · " + s.val),
          (a("crEmoFill").style.width = Math.max(4, s.val) + "%");
      }
    })(),
      f(),
      (function () {
        var t = a("crAdvice");
        if (t) {
          var r = l.models;
          if (r.length) {
            var n = r.slice().sort(function (t, a) {
                return a.prob - t.prob;
              }),
              i = n.slice(0, 3),
              s = n.slice(-3).reverse(),
              c = r
                .filter(function (t) {
                  return "high" === t.riskLevel;
                })
                .sort(function (t, a) {
                  return a.risk - t.risk;
                })
                .slice(0, 3),
              o = marketSentiment(r),
              m = r.filter(function (t) {
                return "BTC" === t.sym;
              })[0],
              d = r.filter(function (t) {
                return "ETH" === t.sym;
              })[0],
              T =
                '<div class="cr-adv-p">市场情绪：<b>' +
                o.label +
                "</b>（" +
                o.val +
                "/100）· " +
                o.total +
                " 个合约中 <b>" +
                o.up +
                "</b> 个 24h 上涨，平均 7 日相对强度 <b>" +
                o.avgScore +
                "/100</b>。";
            T += (r.length === COINS.length
              ? "覆盖 <b>" + r.length + "/" + COINS.length + "</b> 全覆盖，统计已拉满。"
              : "覆盖 <b>" + r.length + "/" + COINS.length + "</b>（未拉满，缺 " + (COINS.length - r.length) + " 个）。");
            var st = { strong: 0, mid: 0, weak: 0 };
            r.forEach(function (x) { if (x.prob >= 65) st.strong++; else if (x.prob >= 45) st.mid++; else st.weak++; });
            T += "分布：相对强势 <b>" + st.strong + "</b> 个 · 中性 <b>" + st.mid + "</b> 个 · 相对弱势 <b>" + st.weak + "</b> 个。";
            m &&
              (T +=
                " BTC " +
                u(m.price) +
                "（24h " +
                p(m.chg24) +
                "，7日相对评分 " +
                m.prob +
                "/100，" +
                e(m.advice) +
                "）。"),
              d &&
                (T +=
                  " ETH " +
                  u(d.price) +
                  "（24h " +
                  p(d.chg24) +
                  "，7日相对评分 " +
                  d.prob +
                  "/100）。"),
              (T += "</div>"),
              (T +=
                '<div class="cr-adv-sub">📈 技术面最强的 3 个</div><div class="cr-adv-chips">' +
                g(i, function (t) {
                  return (
                    '<span class="cr-adv-chip" data-sym="' +
                    e(t.sym) +
                    '">' +
                    e(t.sym) +
                    ' <b style="color:' +
                    h(t.prob) +
                    '">' +
                    t.prob +
                    "/100</b></span>"
                  );
                }) +
                "</div>"),
              (T +=
                '<div class="cr-adv-sub">📉 技术面最弱的 3 个</div><div class="cr-adv-chips">' +
                g(s, function (t) {
                  return (
                    '<span class="cr-adv-chip" data-sym="' +
                    e(t.sym) +
                    '">' +
                    e(t.sym) +
                    ' <b style="color:' +
                    h(t.prob) +
                    '">' +
                    t.prob +
                    "/100</b></span>"
                  );
                }) +
                "</div>"),
              c.length &&
                (T +=
                  '<div class="cr-adv-sub">⚠️ 回调风险最高</div><div class="cr-adv-chips">' +
                  g(c, function (t) {
                    return (
                      '<span class="cr-adv-chip cr-chip-risk" data-sym="' +
                      e(t.sym) +
                      '">' +
                      e(t.sym) +
                      " <b>风险 " +
                      t.risk +
                      "</b></span>"
                    );
                  }) +
                  "</div>"),
              (T +=
                '<div class="cr-adv-note">以上 7 日相对技术强度评分由横截面规则模型计算（50=当前币池中位），仅描述相对强弱，<b>不是上涨概率，也不是开单依据</b>；开单请看上方 1 小时顺势模型。仅供研究参考，不构成投资建议，加密货币波动极大，请注意控制风险。</div>'),
              (t.innerHTML = T),
              t.querySelectorAll("[data-sym]").forEach(function (t) {
                t.addEventListener("click", function () {
                  y(t.getAttribute("data-sym"));
                });
              });
          } else
            t.innerHTML = '<div class="cr-empty">加载行情后自动生成…</div>';
        }
        function g(t, a) {
          return t
            .map(function (t) {
              return a(t);
            })
            .join("");
        }
      })();
  }
  function v(t, e) {
    var r = a("crStatus");
    r && ((r.className = "cr-status" + (e ? " " + e : "")), (r.innerHTML = t));
  }
  function applyTickers(tm) {
    if (!l.rawRows || !COINS.length) return null;
    l.tickerMap = tm || {};
    var now = Date.now(),
      dayStart = Math.floor(now / 864e5) * 864e5,
      models = [],
      fallback = (window.CRYPTO_SNAPSHOT && window.CRYPTO_SNAPSHOT.tickers) || {};
    COINS.forEach(function (coin) {
      var rows = l.rawRows[coin.gate];
      if (!rows || rows.length < 60) return;
      var tk = (l.tickerMap && l.tickerMap[coin.gate]) || fallback[coin.gate] || {};
      var px = +tk.last;
      if (px > 0) {
        var last = rows[rows.length - 1];
        if (last.t === dayStart) {
          last.c = px;
          if (px > last.h) last.h = px;
          if (px < last.l) last.l = px;
        } else if (last.t < dayStart) {
          rows.push({ t: dayStart, o: last.c, h: Math.max(last.c, px), l: Math.min(last.c, px), c: px, v: +tk.volume_24h_base || 0 });
          if (rows.length > 120) rows.shift();
        }
      }
      models.push(analyzeCoin(coin, rows, tk));
    });
    if (!models.length) return null;
    finalizeScores(models);
    l.models = models;
    l.loadedAt = now;
    l.source = "Gate.io USDT 永续合约";
    return models;
  }
  function publishSignalScores() {
    if (!l.rawRows) return;
    var prev = [];
    COINS.forEach(function (coin) {
      var rows = l.rawRows[coin.gate];
      if (!rows || rows.length < 61) return;
      var tk = (l.tickerMap && l.tickerMap[coin.gate]) || {};
      prev.push(analyzeCoin(coin, rows.slice(0, -1), tk));
    });
    finalizeScores(prev);
    var by = {};
    prev.forEach(function (m) { by[m.sym] = m.prob; });
    try {
      window.CRYPTO_DAILY_SIGNAL = { ts: Date.now(), bySym: by };
      window.dispatchEvent(new CustomEvent("crypto:daily"));
    } catch (e) {}
  }
  function showLoadError(err) {
    if (!l.models.length) {
      var fix = !0 === window.crossOriginIsolated
        ? '<br><span style="color:#ffb457">检测到页面仍被旧版离线缓存做了跨域隔离，行情请求被浏览器拦截了。点下面按钮清理并重载即可恢复。</span><br><button class="ghost-btn" id="crFixSw" style="margin:12px auto 0;display:inline-block;padding:8px 18px">清理旧缓存并重载</button>'
        : "";
      a("crList").innerHTML =
        '<div class="cr-empty">行情接口暂时不可用：' + e((err && err.message) || "网络错误") + fix +
        '<br><button class="ghost-btn" id="crRetry" style="margin:12px auto 0;display:inline-block;padding:8px 18px">重试</button></div>';
      var rb = a("crRetry");
      if (rb) rb.onclick = function () { D(); };
      var fs = a("crFixSw");
      if (fs) fs.onclick = function () {
        try {
          navigator.serviceWorker.getRegistrations().then(function (rs) {
            return Promise.all(rs.map(function (r) { return r.unregister(); }));
          }).then(function () { location.reload(); });
        } catch (t) { location.reload(); }
      };
    }
    v('<span class="cr-dot cr-dot-err"></span>实时刷新失败：' + e((err && err.message) || "网络错误") +
      (l.models.length ? " · 当前显示 " + fullTime(l.loadedAt) + " 的" + (l.source === "内置快照" ? "快照" : "数据") : " · 请稍后重试"), "err");
  }
  function refreshTickers() {
    if (m) return m;
    var t0 = Date.now();
    m = (async function () {
      try {
        var tm = await fetchTickers();
        var ok = applyTickers(tm);
        if (!ok) throw new Error("没有可用的日线快照");
        l.lastTickerAt = Date.now();
        S();
        v('<span class="cr-dot cr-dot-ok"></span>实时已更新 ' + g(l.loadedAt) + " · 覆盖 " + l.models.length + "/" + COINS.length + " 个合约" + (l.models.length === COINS.length ? "（已拉满）" : "") + " · 批量行情耗时 " + ((Date.now() - t0) / 1000).toFixed(2) + "s · 每 15 秒刷新", "ok");
      } catch (err) {
        if (l.models.length) {
          v('<span class="cr-dot cr-dot-err"></span>实时刷新超时/失败（' + e((err && err.message) || "网络错误") + '）· 继续显示 ' + g(l.lastTickerAt || l.loadedAt) + ' 的数据，稍后自动重试', "err");
        } else {
          showLoadError(err);
        }
      }
    })().finally(function () { m = null; });
    return m;
  }
  function loadFull() {
    if (m) return m;
    m = (async function () {
      try {
        v('<span class="cr-dot cr-dot-load"></span>未找到内置快照，正在拉取 ' + COINS.length + " 个永续合约日线…");
        var r = await fetchAll(function (done, total) {
          v('<span class="cr-dot cr-dot-load"></span>正在拉取日线 ' + done + "/" + total + "…");
        });
        if (!r.list.length) throw new Error("永续合约行情源暂时无法访问");
        l.rawRows = {};
        r.list.forEach(function (item) { l.rawRows[item.coin.gate] = item.rows; });
        var tm = {};
        try { tm = await fetchTickers(); } catch (e) {}
        applyTickers(tm);
        publishSignalScores();
        S();
        l.lastTickerAt = Date.now();
        v('<span class="cr-dot cr-dot-ok"></span>实时拉取完成 ' + g(l.loadedAt) + " · 来源 " + l.source + " · 覆盖 " + l.models.length + "/" + COINS.length + " 个合约 · 每 15 秒刷新", "ok");
      } catch (err) {
        showLoadError(err);
      }
    })().finally(function () { m = null; });
    return m;
  }
  function snapshotModels() {
    try {
      var snap = window.CRYPTO_SNAPSHOT;
      if (!snap || !snap.daily) return null;
      var raw = {},
        models = [],
        prev = [],
        tmap = snap.tickers || {};
      COINS.forEach(function (coin) {
        var norm = parseSnapSeries(snap.daily[coin.gate]);
        if (norm.length < 60) return;
        raw[coin.gate] = norm;
        var tk = tmap[coin.gate] || {};
        var px = +tk.last;
        if (px > 0) {
          var last = norm[norm.length - 1];
          last.c = px;
          if (px > last.h) last.h = px;
          if (px < last.l) last.l = px;
        }
        models.push(analyzeCoin(coin, norm, tk));
        if (norm.length >= 61) prev.push(analyzeCoin(coin, norm.slice(0, -1), tk));
      });
      if (!models.length) return null;
      finalizeScores(models);
      finalizeScores(prev);
      var by = {};
      prev.forEach(function (m) { by[m.sym] = m.prob; });
      window.CRYPTO_DAILY_SIGNAL = { ts: snap.ts || Date.now(), bySym: by };
      return { ts: snap.ts || Date.now(), models: models, raw: raw };
    } catch (e) {
      return null;
    }
  }
  function D() {
    var panel = a("panel-crypto");
    if (!panel || panel.classList.contains("hidden")) return;
    if (!l.models.length && !l.cacheTried) {
      l.cacheTried = true;
      // 先把网络请求打出去，再算内置快照，网络与本地计算并行
      try { fetchTickers().catch(function () {}); } catch (e) {}
      var r = snapshotModels();
      if (r) {
        l.models = r.models;
        l.rawRows = r.raw;
        l.loadedAt = r.ts;
        l.source = "内置快照";
        var tc = loadTickerCache(), tcNote = "";
        if (tc) {
          try { applyTickers(tc.map); tcNote = " + 实时价缓存(" + g(tc.ts) + ")"; } catch (e) {}
        }
        S();
        v('<span class="cr-dot cr-dot-load"></span>已秒载 ' + l.models.length + " 币内置快照" + tcNote + " · 正在后台刷新实时价…");
        refreshTickers();
      } else {
        loadFull();
      }
    } else if (l.models.length && !m && Date.now() - l.lastTickerAt >= 15e3) {
      refreshTickers();
    }
  }
  function U() { D(); }
  function y(t) {
    var r = l.models.filter(function (a) {
      return a.sym === t;
    })[0];
    if (r) {
      (a("crModalTitle").innerHTML =
        e(r.sym) +
        ' <span class="cr-cn">' +
        e(r.name) +
        '</span> <span class="cr-tag cr-tag-' +
        r.aCls +
        '">' +
        e(r.advice) +
        "</span>"),
        (a("crMPrice").textContent = u(r.price)),
        (a("crMChg").innerHTML =
          '24h <b class="' +
          (r.chg24 >= 0 ? "cr-up" : "cr-down") +
          '">' +
          p(r.chg24) +
          '</b> · 7日 <b class="' +
          (r.chg7 >= 0 ? "cr-up" : "cr-down") +
          '">' +
          p(r.chg7) +
          '</b> · 30日 <b class="' +
          (r.chg30 >= 0 ? "cr-up" : "cr-down") +
          '">' +
          p(r.chg30) +
          "</b>");
      var n = a("crMProb");
      (n.textContent = r.prob + " / 100"), (n.style.color = h(r.prob));
      var i = r.macd.dif >= r.macd.dea ? "金叉" : "死叉",
        s = { high: "高", mid: "中", low: "低" }[r.riskLevel],
        o = [
          [
            "RSI(14)",
            r.rsi14.toFixed(1),
            r.rsi14 >= 70 ? "cr-up" : r.rsi14 <= 30 ? "cr-down" : "",
          ],
          ["MACD", i, "金叉" === i ? "cr-up" : "cr-down"],
          [
            "KDJ · J",
            r.kdj.j.toFixed(1),
            r.kdj.j > 100 ? "cr-up" : r.kdj.j < 0 ? "cr-down" : "",
          ],
          [
            "布林 %B",
            r.bb.pctB.toFixed(2),
            r.bb.pctB > 1 ? "cr-up" : r.bb.pctB < 0 ? "cr-down" : "",
          ],
          ["ATR 日波幅", r.atrPct.toFixed(2) + "%", ""],
          [
            "量比 5/20",
            r.volRatio.toFixed(2),
            r.volRatio > 1.2 ? "cr-up" : r.volRatio < 0.8 ? "cr-down" : "",
          ],
          ["连涨天数", r.streak + " 天", r.streak >= 4 ? "cr-up" : ""],
          ["距90日高点", r.dd.toFixed(1) + "%", "cr-down"],
          ["20日支撑", u(r.low20), ""],
          ["20日阻力", u(r.high20), ""],
          ["MA20", r.ma20 ? u(r.ma20) : "--", ""],
          [
            "回调风险",
            r.risk + " · " + s,
            "high" === r.riskLevel
              ? "cr-up"
              : "mid" === r.riskLevel
                ? ""
                : "cr-down",
          ],
        ];
      a("crMGrid").innerHTML = o
        .map(function (t) {
          return (
            '<div class="cr-mcell"><div class="cr-mlab">' +
            t[0] +
            '</div><div class="cr-mval ' +
            t[2] +
            '">' +
            t[1] +
            "</div></div>"
          );
        })
        .join("");
      var m =
        '<div class="cr-madv-line">相对强度结论：<b style="color:' +
        h(r.prob) +
        '">' +
        e(r.advice) +
        "</b> · 7日相对评分 " +
        r.prob +
        "/100（非胜率） · 回调风险 " +
        r.risk +
        "/100（" +
        s +
        '）</div><ul class="cr-mwhy">' +
        r.reasons
          .map(function (t) {
            return "<li>" + e(t) + "</li>";
          })
          .join("") +
        "</ul>";
      (a("crMAdvice").innerHTML = m),
        a("crModal").classList.remove("hidden"),
        (function (t, a) {
          if (t && a) {
            var e = t.getContext("2d"),
              r = t.width,
              n = t.height;
            e.clearRect(0, 0, r, n);
            var i,
              s = a.rows,
              o = Math.min(70, s.length),
              l = s.length - o,
              m = s.slice(l),
              u = s.map(function (t) {
                return t.c;
              }),
              p = c(u, 20),
              T = c(u, 60),
              g = r - 8 - 58,
              h = n - 20 - 42 - 8,
              f = h + 8,
              S = n - 20,
              v = -1 / 0,
              D = 1 / 0;
            for (i = 0; i < o; i++) {
              m[i].h > v && (v = m[i].h), m[i].l < D && (D = m[i].l);
              var U = p[l + i],
                y = T[l + i];
              U && (U > v && (v = U), U < D && (D = U)),
                y && (y > v && (v = y), y < D && (D = y));
            }
            var A = v - D || 0.05 * v || 1;
            (v += 0.04 * A), (D -= 0.04 * A);
            var b = function (t) {
                return 8 + ((t + 0.5) * g) / o;
              },
              E = function (t) {
                return h - ((t - D) / (v - D)) * (h - 12);
              },
              M = Math.max(2, (g / o) * 0.62);
            for (
              e.font = "10px Inter, sans-serif",
                e.textBaseline = "middle",
                i = 0;
              i <= 4;
              i++
            ) {
              var _ = 12 + ((h - 12) * i) / 4,
                L = v - ((v - D) * i) / 4;
              (e.strokeStyle = "rgba(255,255,255,.06)"),
                (e.lineWidth = 1),
                e.beginPath(),
                e.moveTo(8, _),
                e.lineTo(r - 58, _),
                e.stroke(),
                (e.fillStyle = "#8992ae"),
                (e.textAlign = "left"),
                e.fillText(d(L), r - 58 + 4, _);
            }
            var I = 0;
            for (
              m.forEach(function (t) {
                t.v > I && (I = t.v);
              }),
                m.forEach(function (t, a) {
                  var r = t.c >= t.o,
                    n = r ? "#ff5e7e" : "#4dd4ac",
                    i = b(a);
                  e.fillStyle = r
                    ? "rgba(255,94,126,.38)"
                    : "rgba(77,212,172,.38)";
                  var s = (t.v / (I || 1)) * (S - f);
                  e.fillRect(i - M / 2, S - s, M, s),
                    (e.strokeStyle = n),
                    (e.fillStyle = n),
                    (e.lineWidth = 1),
                    e.beginPath(),
                    e.moveTo(i, E(t.h)),
                    e.lineTo(i, E(t.l)),
                    e.stroke();
                  var c = E(t.o),
                    o = E(t.c),
                    l = Math.min(c, o),
                    m = Math.max(1, Math.abs(o - c));
                  e.fillRect(i - M / 2, l, M, m);
                }),
                k(p, "#f0b429"),
                k(T, "#7c93ff"),
                e.fillStyle = "#6f7896",
                e.textAlign = "center",
                e.textBaseline = "alphabetic",
                i = 0;
              i < o;
              i += 12
            ) {
              var O = new Date(m[i].t);
              e.fillText(O.getMonth() + 1 + "/" + O.getDate(), b(i), n - 6);
            }
            (e.textAlign = "left"),
              (e.textBaseline = "middle"),
              (e.fillStyle = "#f0b429"),
              e.fillText("MA20", 10, 18),
              (e.fillStyle = "#7c93ff"),
              e.fillText("MA60", 50, 18);
          }
          function k(t, a) {
            e.beginPath();
            for (var r = !1, n = 0; n < o; n++) {
              var i = t[l + n];
              if (i) {
                var s = b(n),
                  c = E(i);
                r ? e.lineTo(s, c) : (e.moveTo(s, c), (r = !0));
              } else r = !1;
            }
            (e.strokeStyle = a), (e.lineWidth = 1.2), e.stroke();
          }
        })(a("crChart"), r);
    }
  }
  function A() {
    var t = document.querySelector('#tabbar .tab[data-tab="crypto"]');
    window.addEventListener("crypto:pro", function () { setTimeout(U, 0); });
    if (t)
      t.addEventListener("click", function () {
        setTimeout(U, 0);
      });
    else if (a("crGate")) {
      window.addEventListener("crypto:unlock", function () {
        setTimeout(U, 0);
      });
      var e = a("panel-crypto");
      e && !e.classList.contains("hidden") && setTimeout(U, 0);
    } else setTimeout(U, 0);
    var r = a("crRefresh");
    r &&
      (r.onclick = function () {
        if (l.models.length) refreshTickers();
        else D();
      });
    var n = a("crSort");
    n &&
      n.addEventListener("click", function (t) {
        var a = t.target.closest ? t.target.closest(".cr-chip") : null;
        a &&
          (n.querySelectorAll(".cr-chip").forEach(function (t) {
            t.classList.remove("active");
          }),
          a.classList.add("active"),
          (l.sort = a.dataset.sort),
          f());
      });
    var i = a("crList");
    i &&
      i.addEventListener("click", function (t) {
        var a = t.target.closest ? t.target.closest(".cr-item") : null;
        a && y(a.dataset.sym);
      });
    var s = a("crModalClose");
    s &&
      (s.onclick = function () {
        a("crModal").classList.add("hidden");
      });
    var c = a("crModal");
    c &&
      c.addEventListener("click", function (t) {
        t.target === c && c.classList.add("hidden");
      }),
      setInterval(function () {
        var t = a("panel-crypto");
        t &&
          !t.classList.contains("hidden") &&
          document.body.classList.contains("ai-show-pro") &&
          "visible" === document.visibilityState &&
          l.models.length &&
          !m &&
          Date.now() - l.lastTickerAt >= 15e3 &&
          refreshTickers();
      }, 5e3);
  }
})();
