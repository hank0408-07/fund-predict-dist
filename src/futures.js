!(function () {
  "use strict";
  var t = "https://api.gateio.ws/api/v4/futures/usdt",
    CACHE_KEY = "FUTURES_REC_CACHE_V9",
    CFG = {
      z: 1.6,
      rsiLo: 40,
      rsiHi: 65,
      tp: 0.4,
      sl: 3.5,
      hold: 36,
      fee: 0.05,
      bb: 30,
      fast: 4,
    },
    CFG1H = {
      tf: "k1h",
      z: 1.2,
      rsiLo: 25,
      rsiHi: 75,
      tp: 0.8,
      sl: 4,
      hold: 36,
      fee: 0.05,
      bb: 30,
      fast: 4,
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
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[t];
    });
  }
  function e(t) {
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
  function s(t, a) {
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
    for (
      n[a] = 0 === l ? 100 : 100 - 100 / (1 + o / l), e = a + 1;
      e < t.length;
      e++
    )
      (o = (o * (a - 1) + ((r = t[e] - t[e - 1]) > 0 ? r : 0)) / a),
        (l = (l * (a - 1) + (r < 0 ? -r : 0)) / a),
        (n[e] = 0 === l ? 100 : 100 - 100 / (1 + o / l));
    return n;
  }
  function i(t, a) {
    a = a || 14;
    var n = new Array(t.length).fill(0);
    if (t.length < a + 1) return n;
    var e,
      r,
      s,
      i = [];
    for (e = 1; e < t.length; e++)
      (r = t[e]),
        (s = t[e - 1].c),
        i.push(Math.max(r.h - r.l, Math.abs(r.h - s), Math.abs(r.l - s)));
    var o = 0;
    for (e = 0; e < a; e++) o += i[e];
    for (o /= a, n[a] = o, e = a; e < i.length; e++)
      (o = (o * (a - 1) + i[e]) / a), (n[e + 1] = o);
    return n;
  }
  function o(t, a, n) {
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
  function l(t, a, n) {
    n = n || CFG;
    var e = t.map(function (t) {
        return t.c;
      }),
      r = o(e, a, n.bb),
      l = o(e, a, n.fast);
    if (null === r || null === l) return null;
    var c = s(e.slice(0, a + 1), 14),
      m = i(t.slice(0, a + 1), 14),
      g = c[a],
      u = m[a],
      f = 0;
    return (
      r < -n.z && g < n.rsiLo && l < 0
        ? (f = 1)
        : r > n.z && g > n.rsiHi && l > 0 && (f = -1),
      { dir: f, z: r, z4: l, rsi: g, atr: u, close: e[a], i: a }
    );
  }
  function c(t, a) {
    a = a || CFG;
    for (
      var n = t.map(function (t) {
          return t.c;
        }),
        e = s(n, 14),
        r = i(t, 14),
        l = [],
        c = 0,
        m = 0,
        g = 0,
        u = 0,
        f = 0,
        h = [],
        d = 1,
        y = 1,
        T = 0,
        v = a.bb;
      v < t.length - a.hold - 1;
      v++
    ) {
      var p = o(n, v, a.bb),
        S = o(n, v, a.fast);
      if (null !== p && null !== S) {
        var D = 0;
        if (
          (p < -a.z && e[v] < a.rsiLo && S < 0
            ? (D = 1)
            : p > a.z && e[v] > a.rsiHi && S > 0 && (D = -1),
          D)
        ) {
          var A = t[v + 1].o,
            U = r[v];
          if (U && A) {
            for (
              var _ = a.tp * U, w = a.sl * U, b = 0, M = 0, E = 1;
              E <= a.hold;
              E++
            ) {
              var I = t[v + E];
              if (D > 0) {
                if (I.l <= A - w) {
                  (b = -1), (M = ((-a.sl * U) / A) * 100);
                  break;
                }
                if (I.h >= A + _) {
                  (b = 1), (M = ((a.tp * U) / A) * 100);
                  break;
                }
              } else {
                if (I.h >= A + w) {
                  (b = -1), (M = ((-a.sl * U) / A) * 100);
                  break;
                }
                if (I.l <= A - _) {
                  (b = 1), (M = ((a.tp * U) / A) * 100);
                  break;
                }
              }
            }
            b || ((M = 100 * (t[v + a.hold].c / A - 1) * D), g++),
              u++,
              (f += M -= 2 * a.fee),
              h.push(M > 0 ? 1 : 0),
              M > 0 ? c++ : m++,
              l.push({ win: M > 0 ? 1 : 0, ret: M, ts: t[v + 1].t, dir: D }),
              (d *= 1 + M / 100) > y && (y = d);
            var O = ((y - d) / y) * 100;
            O > T && (T = O);
          }
        }
      }
    }
    for (var F = 100, C = 0, L = 100; L < h.length; L++) {
      for (var H = 0, P = L - 100; P < L; P++) H += h[P];
      var R = (H / 100) * 100;
      R < F && (F = R), R > C && (C = R);
    }
    return {
      n: u,
      W: c,
      L: m,
      T: g,
      win: u ? (c / u) * 100 : 0,
      avg: u ? f / u : 0,
      trades: l,
      rollWin: h.length >= 100 ? F : null,
      rollHi: h.length >= 100 ? C : null,
      maxDD: T,
      equity: d,
    };
  }
  function m(t, a, n) {
    (a = a || CFG), (n = n || CFG1H);
    var e = [],
      r = {},
      s = { 15: 0, 60: 0 };
    FCOINS.forEach(function (i) {
      var o = t.rows[i.gate],
        l = t.h1 ? t.h1[i.gate] : null;
      if (o && !(o.length < a.bb + a.hold + 2)) {
        var m = c(o, a),
          g = l && l.length > n.bb + n.hold + 2 ? c(l, n) : null;
        (r[i.sym] = {
          win: ((m.W + (g ? g.W : 0)) / (m.n + (g ? g.n : 0))) * 100,
          n: m.n + (g ? g.n : 0),
          n15: m.n,
          n60: g ? g.n : 0,
          win15: m.win,
          win60: g ? g.win : 0,
        }),
          (e = e.concat(m.trades)),
          (s[15] += m.n),
          g && ((e = e.concat(g.trades)), (s[60] += g.n));
      }
    }),
      e.sort(function (t, a) {
        return t.ts - a.ts;
      });
    for (var i = 0, o = 0, l = 0; l < e.length; l++)
      e[l].win && i++, (o += e[l].ret);
    var m = e.length,
      g = (function (t) {
        if (!t || t.length < 100)
          return { rollWin: null, rollHi: null, ten8: null };
        for (var a = 100, n = 0, e = 100; e < t.length; e++) {
          for (var r = 0, s = e - 100; s < e; s++) r += t[s].win;
          var i = (r / 100) * 100;
          i < a && (a = i), i > n && (n = i);
        }
        for (var o = 0, l = 0, c = 0; c + 10 <= t.length; c += 10) {
          for (var m = 0, g = c; g < c + 10; g++) m += t[g].win;
          o++, m >= 8 && l++;
        }
        return { rollWin: a, rollHi: n, ten8: o ? l / o : null };
      })(e);
    return {
      n: m,
      W: i,
      L: m - i,
      T: 0,
      win: m ? (i / m) * 100 : 0,
      avg: m ? o / m : 0,
      rollWin: g.rollWin,
      rollHi: g.rollHi,
      ten8: g.ten8,
      per: r,
      byTF: s,
    };
  }
  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }
  function g(t, a, tries) {
    var n = 0, maxTries = tries || 3;
    function attempt() {
      n++;
      var ctrl = "undefined" != typeof AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, a || 6e3);
      var opts = { headers: { Accept: "application/json" } };
      if (ctrl) opts.signal = ctrl.signal;
      return fetch(t, opts)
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
  function u(t, a) {
    if (!Array.isArray(t) || !t.length) return a;
    var n,
      e = {};
    for (n = 0; n < t.length; n++) e[t[n].t] = t[n];
    for (n = 0; n < a.length; n++) e[a[n].t] = a[n];
    var r = Object.keys(e)
      .map(Number)
      .sort(function (t, a) {
        return t - a;
      });
    return (
      r.length > 180 && (r = r.slice(r.length - 180)),
      r.map(function (t) {
        return e[t];
      })
    );
  }
  function f() {
    try {
      var t = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (
        !t ||
        !t.rows ||
        !t.h1 ||
        !t.ts ||
        Date.now() - t.ts > 18e4 ||
        t.ok < Math.floor(0.8 * FCOINS.length)
      )
        return null;
      var a = Date.now(),
        n = 0;
      for (var e in t.rows) {
        var r = t.rows[e];
        if (r && r.length) {
          var s = r[r.length - 1],
            i = +s.t < 1e11 ? 1e3 * +s.t : +s.t,
            o = t.h1[e];
          if (o && o.length) {
            var l = o[o.length - 1],
              c = +l.t < 1e11 ? 1e3 * +l.t : +l.t;
            a - i < 15e5 && a - i > -3e5 && a - c < 54e5 && a - c > -3e5 && n++;
          }
        }
      }
      return n >= Math.floor(0.8 * FCOINS.length) ? t : null;
    } catch (t) {
      return null;
    }
  }
  function snapCache() {
    try {
      var snap = window.CRYPTO_SNAPSHOT;
      if (!snap || !snap.m15 || !snap.h1 || !snap.daily) return null;
      var rows = {}, h1 = {}, price = {}, tmap = {}, ok = 0;
      FCOINS.forEach(function (coin) {
        var rows15 = parseSnapRows(snap.m15[coin.gate]),
          rows1h = parseSnapRows(snap.h1[coin.gate]);
        if (rows15.length < 60 || rows1h.length < 60) return;
        rows[coin.gate] = rows15;
        h1[coin.gate] = rows1h;
        var tk = (snap.tickers && snap.tickers[coin.gate]) || {};
        var last = +tk.last || 0;
        if (!last) {
          var dr = snap.daily[coin.gate];
          if (dr && !Array.isArray(dr) && Array.isArray(dr.r) && dr.r.length) {
            last = +dr.r[dr.r.length - 1][3] || 0;
          } else if (Array.isArray(dr) && dr.length) {
            var dl = dr[dr.length - 1];
            last = (Array.isArray(dl) ? +dl[3] : +dl.c) || 0;
          }
        }
        if (last > 0) { price[coin.gate] = last; ok++; }
        if (tk && (tk.last || tk.volume_24h || tk.change_percentage)) tmap[coin.gate] = tk;
      });
      return ok ? { rows: rows, h1: h1, fund: {}, price: price, tmap: tmap, cmap: {}, ok: ok, ts: snap.ts || Date.now() } : null;
    } catch (e) {
      return null;
    }
  }
  async function h(a) {
    var raw15 = {},
      raw1h = {},
      rawTk = {},
      rawDone = 0,
      o = f(),
      snapBase = null,
      l = {},
      c = {},
      m = {},
      h = {},
      d = 0,
      y = FCOINS.length,
      T = Date.now();
    if (!o) {
      snapBase = snapCache();
      if (snapBase && snapBase.ts && Date.now() - snapBase.ts <= 72e5) o = snapBase;
    }
    var baseFresh = !!o && !!o.ts && Date.now() - o.ts <= 72e5;
    await (async function (t, a, n) {
      var e = new Array(t.length),
        r = 0;
      async function s() {
        for (; r < t.length; ) {
          var a = r++;
          try {
            e[a] = await n(t[a], a);
          } catch (t) {
            e[a] = null;
          }
        }
      }
      for (var i = [], o = 0; o < Math.min(a, t.length); o++) i.push(s());
      return await Promise.all(i), e;
    })(FCOINS, 16, async function (n) {
      try {
        var e = !!(baseFresh && o && o.rows && o.rows[n.gate] && o.h1 && o.h1[n.gate]),
          r = e ? 30 : 120,
          i = await Promise.all([
            g(
              t +
                "/candlesticks?contract=" +
                n.gate +
                "&interval=15m&limit=" +
                r,
              9e3,
              2,
            ),
            g(
              t +
                "/candlesticks?contract=" +
                n.gate +
                "&interval=1h&limit=" +
                r,
              9e3,
              2,
            ),
            g(
              t +
                "/tickers?contract=" +
                encodeURIComponent(n.gate),
              7e3,
              2,
            ).catch(function () { return null; }),
          ]);
        if (
          Array.isArray(i[0]) &&
          i[0].length &&
          Array.isArray(i[1]) &&
          i[1].length
        ) {
          raw15[n.gate] = i[0];
          raw1h[n.gate] = i[1];
          if (Array.isArray(i[2]) && i[2].length) rawTk[n.gate] = i[2][0];
        }
      } catch (t) {}
      rawDone++;
      a && a(rawDone, y);
    });
    var s = {}, snapTickers = (window.CRYPTO_SNAPSHOT && window.CRYPTO_SNAPSHOT.tickers) || {};
    FCOINS.forEach(function (n) {
      var f = raw15[n.gate],
        v = raw1h[n.gate];
      if (
        !Array.isArray(f) ||
        !f.length ||
        !Array.isArray(v) ||
        !v.length
      )
        return;
      var e = !!(o && o.rows && o.rows[n.gate] && o.h1 && o.h1[n.gate]),
        p = f.map(function (t) {
          var tt = +t.t;
          return { t: tt < 1e11 ? tt * 1e3 : tt, o: +t.o, h: +t.h, l: +t.l, c: +t.c, v: +t.v };
        }),
        S = v.map(function (t) {
          var tt = +t.t;
          return { t: tt < 1e11 ? tt * 1e3 : tt, o: +t.o, h: +t.h, l: +t.l, c: +t.c, v: +t.v };
        });
      if (
        (e && ((p = u(o.rows[n.gate], p)), (S = u(o.h1[n.gate], S))),
        p.length < 120 || S.length < 120)
      )
        return;
      var D = p[p.length - 1],
        A = S[S.length - 1],
        U = D && (+D.t < 1e11 ? 1e3 * +D.t : +D.t),
        _ = A && (+A.t < 1e11 ? 1e3 * +A.t : +A.t),
        tk = rawTk[n.gate] || snapTickers[n.gate] || {},
        b = +(tk.last) || 0;
      // 实时 ticker 未拿到时，用最新 15m K 线收盘价作为现价，不阻塞整个刷新
      if (!(b > 0) || Math.abs(b - D.c) / D.c >= 0.02) b = D.c;
      var vol24 = +(tk.volume_24h) || 0,
        chg24 = +(tk.change_percentage);
      if (!isFinite(chg24)) chg24 = 0;
      if (!vol24) {
        vol24 = S.slice(-24).reduce(function (acc, row) { return acc + (+row.v || 0); }, 0);
      }
      if (!isFinite(chg24) || (!rawTk[n.gate] && !snapTickers[n.gate])) {
        var prev = S.length > 24 ? S[S.length - 25].c : S[0].c;
        chg24 = prev > 0 ? ((A.c - prev) / prev) * 100 : 0;
      }
      var tkRow = {
        contract: n.gate,
        last: String(b),
        volume_24h: String(vol24),
        change_percentage: String(chg24),
        funding_rate_indicative: String(tk.funding_rate_indicative || 0),
      };
      if (
        D &&
        isFinite(D.c) &&
        D.c > 0 &&
        T - U < 15e5 &&
        T - U > -3e5 &&
        A &&
        isFinite(A.c) &&
        A.c > 0 &&
        T - _ < 54e5 &&
        T - _ > -3e5 &&
        b > 0 &&
        Math.abs(b - D.c) / D.c < 0.02
      ) {
        l[n.gate] = p;
        c[n.gate] = S;
        h[n.gate] = b;
        s[n.gate] = tkRow;
        d++;
      }
    });
    return {
      rows: l,
      h1: c,
      fund: m,
      price: h,
      tmap: s,
      cmap: {},
      ok: d,
      ts: Date.now(),
    };
  }
  function d(t) {
    var a = m(t, CFG, CFG1H),
      n = [],
      e = [],
      r = [];
    return (
      FCOINS.forEach(function (s) {
        var i = t.rows[s.gate],
          o = t.h1 ? t.h1[s.gate] : null;
        if (
          !(
            !i ||
            i.length < CFG.bb + CFG.hold + 2 ||
            !o ||
            o.length < CFG1H.bb + CFG1H.hold + 2
          )
        )
          if (
            (function (t) {
              if (!t || t.length < 40) return 100;
              var a,
                n = Date.now() - 432e6,
                e = 0,
                r = 0;
              for (a = 0; a < t.length; a++)
                t[a].ts >= n && (r++, (e += t[a].win));
              if (r < 40) {
                var s = t.slice(Math.floor(t.length / 2));
                for (r = s.length, a = 0; a < r; a++) e += s[a].win;
              }
              return r ? (e / r) * 100 : 100;
            })(c(i, CFG).trades.concat(c(o, CFG1H).trades)) < 78
          )
            r.push(s.sym);
          else {
            var m = t.tmap[s.gate] || {},
              g = t.cmap[s.gate] || {},
              u = l(o, o.length - 2, CFG1H),
              f = l(i, i.length - 2, CFG),
              h = null,
              d = CFG,
              y = 15;
            u && u.dir
              ? ((h = u), (d = CFG1H), (y = 60))
              : f && f.dir && ((h = f), (d = CFG), (y = 15));
            var T = t.price ? t.price[s.gate] : +m.last || 0;
            if (T && isFinite(T) && !(T <= 0))
              if (h) {
                var v = h.atr || 0.005 * T;
                if (
                  isFinite(v) &&
                  !(v <= 0) &&
                  !(Math.abs(T - h.close) > 1.5 * v)
                ) {
                  var p,
                    S,
                    D = h.dir,
                    A = T;
                  D > 0
                    ? ((p = A + d.tp * v), (S = A - d.sl * v))
                    : D < 0 && ((p = A - d.tp * v), (S = A + d.sl * v));
                  var U = +(g.long_users || 0),
                    _ = +(g.short_users || 0),
                    w = +(
                      m.funding_rate_indicative ||
                      g.funding_rate_indicative ||
                      0
                    ),
                    b = t.fund[s.gate] || [],
                    M = b.length
                      ? b.slice(-9).reduce(function (t, a) {
                          return t + (+a.r || 0);
                        }, 0) / Math.min(9, b.length)
                      : w,
                    E = a.per[s.sym] || { n: 0, win: 0 },
                    I = {
                      sym: s.sym,
                      name: s.name,
                      gate: s.gate,
                      dir: D,
                      tf: y,
                      z: +h.z.toFixed(2),
                      z4: +h.z4.toFixed(2),
                      rsi: +h.rsi.toFixed(1),
                      price: A,
                      tp: p,
                      sl: S,
                      atrPct: +((v / A) * 100).toFixed(2),
                      fr: w,
                      avgFr: M,
                      longUsers: U,
                      shortUsers: _,
                      lsRatio: _ ? (U / _).toFixed(2) : null,
                      pos: +(g.position_size || 0),
                      vol24: +(m.volume_24h || 0),
                      chg24: +(m.change_percentage || 0),
                      coinWin: E.win,
                      coinN: E.n,
                      coinWin15: E.win15,
                      coinWin60: E.win60,
                      dist: D ? 0 : Math.min(Math.abs(h.z) - CFG.z, 99),
                    },
                    O = 60 === y ? E.win60 || E.win : E.win15 || E.win;
                  (I.score =
                    (D ? 1 : 0) *
                    (0.4 * a.win +
                      0.35 * O +
                      0.6 * Math.min(20, 4 * Math.log10(1 + I.vol24)) +
                      (60 === y ? 5 : 0) +
                      (D > 0 && M < 0 ? 4 : 0) +
                      (D < 0 && M > 0 ? 4 : 0) -
                      0.5 *
                        Math.min(
                          12,
                          Math.abs(h.z) - (60 === y ? CFG1H.z : CFG.z),
                        ))),
                    D ? n.push(I) : Math.abs(h.z) >= 1.2 && e.push(I);
                }
              } else {
                var F = u && Math.abs(u.z) >= 1.2 ? u : f;
                if (
                  F &&
                  isFinite(F.z) &&
                  isFinite(F.atr) &&
                  F.atr > 0 &&
                  Math.abs(T - F.close) <= 1.5 * F.atr
                ) {
                  var C = Math.max(
                    0,
                    (F.dir ? CFG.z : CFG1H.z) - Math.abs(F.z),
                  );
                  e.push({
                    sym: s.sym,
                    name: s.name,
                    dir: F.dir || (F.z < 0 ? 1 : -1),
                    z: +F.z.toFixed(2),
                    rsi: +F.rsi.toFixed(1),
                    gap: +C.toFixed(2),
                    price: T,
                  });
                }
              }
          }
      }),
      n.sort(function (t, a) {
        return a.score - t.score;
      }),
      e.sort(function (t, a) {
        return (t.gap || 0) - (a.gap || 0);
      }),
      { recs: n, watch: e.slice(0, 6), bt: a, ts: t.ts, ok: t.ok, suspended: r }
    );
  }
  var y = { data: null, loading: !1, loadedAt: 0, triedCache: !1, source: "" },
    T = null;
  function v(t, n) {
    var e = a("fStatus");
    e && ((e.className = "f-status" + (n ? " " + n : "")), (e.innerHTML = t));
  }
  function p(t, a) {
    var r = ((t.sl - t.price) / t.price) * 100 * (t.dir > 0 ? 1 : -1),
      s = Math.max(1, Math.min(3, Math.floor(3.5 / Math.max(0.2, r)))) + " 倍",
      i = isFinite(t.coinWin) ? t.coinWin.toFixed(0) + "%" : "--",
      o = 60 === t.tf ? "1小时稳单" : "15分钟快单";
    return (
      '<div class="f-card ' +
      (t.dir > 0 ? "is-long" : "is-short") +
      '"><div class="f-card-top"><div class="f-sym">' +
      (0 === a
        ? '<span class="f-first">首选</span>'
        : '<span class="f-idx">备选</span>') +
      '<b class="f-bigcoin">' +
      n(t.sym) +
      '</b><span class="f-cn">' +
      n(t.name) +
      "</span>" +
      ((t.dir > 0
        ? '<span class="f-dir long">买涨 ▲</span>'
        : '<span class="f-dir short">买跌 ▼</span>') +
        '<span class="f-tf">') +
      o +
      '</span></div></div><div class="f-levels"><div><span>开仓价格</span><b>' +
      e(t.price) +
      '</b></div><div><span>到这价就卖</span><b class="cr-up">' +
      e(t.tp) +
      '</b></div><div><span>到这价就认输</span><b class="cr-down">' +
      e(t.sl) +
      '</b></div><div><span>开几倍</span><b class="f-lev">' +
      s +
      '</b></div><div class="f-winrow"><span>历史样本胜率 <b>' +
      i +
      "</b></span><span>建议最长持有 <b>9 小时</b> · 请自带止损</span></div></div>"
    );
  }
  function snapData() {
    var snap = snapCache();
    if (!snap) return null;
    var data = d(snap);
    return data && data.recs ? data : null;
  }
  function renderFutures() {
    var t = a("fRecs");
    if (t && y.data) {
      var e = y.data,
        r = e.bt,
        s =
          '<div class="f-summary">历史样本回测 <b>' +
          r.n.toLocaleString("en-US") +
          "</b> 次，历史胜率 <b>" +
          r.win.toFixed(0) +
          "%</b>（样本内统计，不代表未来表现）" +
          (e.suspended && e.suspended.length
            ? '<br><span class="f-susp">自校准已停推 ' +
              e.suspended.length +
              " 个转弱币种</span>"
            : "") +
          "</div>";
      if (e.recs.length) t.innerHTML = s + e.recs.slice(0, 3).map(p).join("");
      else {
        var i = e.watch && e.watch[0];
        t.innerHTML =
          s +
          '<div class="f-empty"><b class="f-empty-title">当前无到点信号</b><br>这是模型按规则过滤后的正常结果，不是行情加载失败；上方排行和 K 线仍可正常查看，页面每 60 秒自动重新检查。' +
          (i
            ? '<br><span class="f-soon">临近信号：<b>' +
              n(i.sym) +
              "</b> " +
              (i.dir > 0 ? "买涨 ▲" : "买跌 ▼") +
              "，再偏一点就到开单点</span>"
            : "") +
          '<br><span class="f-empty-mini">模型数据时间：' +
          fullTime(e.ts) +
          " · 非投资建议</span></div>";
      }
    }
  }
  function S(t) {
    return (
      T ||
      (T = (async function () {
        try {
          v(
            '<span class="cr-dot cr-dot-load"></span>' +
              (y.data ? "当前显示 " + fullTime(y.data.ts) + " 数据 · 正在刷新实时行情…" : "正在拉取实时合约行情…"),
          );
          var t = await h(function (t, a) {
            v(
              '<span class="cr-dot cr-dot-load"></span>' +
                (y.data ? "当前显示 " + fullTime(y.data.ts) + " 数据 · 实时刷新中 " : "正在拉取合约行情 ") +
                t +
                "/" +
                a +
                "…",
            );
          });
          if (!t.ok) throw new Error("合约行情源暂不可达");
          var a = d(t);
          (y.data = a),
            (y.loadedAt = a.ts || Date.now()),
            (y.source = "live"),
            (function (t) {
              try {
                localStorage.setItem(
                  CACHE_KEY,
                  JSON.stringify({
                    ts: t.ts,
                    ok: t.ok,
                    rows: t.rows,
                    h1: t.h1,
                    fund: t.fund,
                    price: t.price,
                    tmap: t.tmap,
                    cmap: t.cmap,
                  }),
                );
              } catch (t) {}
            })(t),
            renderFutures(),
            v(
              '<span class="cr-dot cr-dot-ok"></span>实时已更新 ' +
                g2(y.loadedAt) +
                " · 覆盖 " +
                a.ok +
                "/" +
                FCOINS.length +
                " 个合约 · 每 60 秒自动检查",
              "ok",
            );
        } catch (t) {
          var msg = (t && t.message) || "网络错误";
          v(
            '<span class="cr-dot cr-dot-err"></span>实时刷新失败：' +
              n(msg) +
              (y.data
                ? " · 当前显示 " + fullTime(y.data.ts) + " 的" + (y.source === "snapshot" ? "快照" : y.source === "cache" ? "缓存" : "上次数据")
                : " · 稍后自动再试"),
            "err",
          );
        }
      })().finally(function () {
        T = null;
      }))
    );
  }
  function D() {
    var t = a("panel-crypto");
    if (t && !t.classList.contains("hidden")) {
      if (!y.data && !y.triedCache) {
        y.triedCache = !0;
        var n = (function () {
          try {
            var t = f();
            return t ? d(t) : null;
          } catch (t) {
            return null;
          }
        })();
        var fromSnap = false;
        if (!n) {
          n = snapData();
          fromSnap = !!n;
        }
        if (n) {
          y.data = n;
          y.loadedAt = n.ts || Date.now();
          y.source = fromSnap ? "snapshot" : "cache";
          renderFutures();
          v(
            '<span class="cr-dot cr-dot-load"></span>' +
              (fromSnap ? "已秒载内置快照 · 数据时间 " : "已载入本地缓存 · 数据时间 ") +
              fullTime(n.ts) +
              " · 正在后台更新实时行情…",
          );
          S();
        }
      }
      (!y.data || Date.now() - y.loadedAt > 6e4) && S();
    }
  }
  function initFUI() {
    var t = a("fRefresh");
    t &&
      (t.onclick = function () {
        S();
      }),
      window.addEventListener("crypto:unlock", function () {
        setTimeout(D, 80);
      });
    var n = a("panel-crypto");
    n && !n.classList.contains("hidden") && setTimeout(D, 120),
      setInterval(function () {
        var t = a("panel-crypto");
        t &&
          !t.classList.contains("hidden") &&
          "visible" === document.visibilityState &&
          Date.now() - y.loadedAt >= 6e4 &&
          D();
      }, 15e3);
  }
  "undefined" != typeof module && module.exports
    ? (module.exports = {
        CFG: CFG,
        CFG1H: CFG1H,
        FCOINS: FCOINS,
        rsiSeries: s,
        atrSeries: i,
        zAbove: o,
        signalAt: l,
        backtestRows: c,
        backtestAll: m,
        buildRecs: d,
        fetchFutures: h,
      })
    : "loading" === document.readyState
      ? document.addEventListener("DOMContentLoaded", initFUI)
      : initFUI();
})();
