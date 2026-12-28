// PrefixCalc engineering tools: voltage divider, RC/LC, LED resistor, Ohm's law.
// Pure functions on plain numbers (SI units: V, A, Ω, F, H, Hz, s, W). Depends on si.js (SERIES).
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./si.js'));
  else root.TOOLS = factory(root.SI);
})(this, function (SI) {
  'use strict';
  var TWO_PI = 2 * Math.PI;

  function ToolError(message) { this.message = message; }
  ToolError.prototype = Object.create(Error.prototype);
  function need(cond, msg) { if (!cond) throw new ToolError(msg); }
  function pos(x) { return typeof x === 'number' && isFinite(x) && x > 0; }

  // All values of an E-series between lo and hi (inclusive), ascending.
  function seriesValues(name, lo, hi) {
    var list = SI.SERIES[name], base = SI.seriesBase(name), out = [];
    for (var d = Math.floor(Math.log10(lo)) - 1; d <= Math.ceil(Math.log10(hi)); d++) {
      for (var i = 0; i < list.length; i++) {
        var v = Number((list[i] / base * Math.pow(10, d)).toPrecision(3));
        if (v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9)) out.push(v);
      }
    }
    return out;
  }

  // Smallest standard value >= x (for current-limiting resistors: never exceed the target current).
  function standardAtLeast(x, name) {
    need(pos(x), 'Value must be positive');
    var vals = seriesValues(name, x / 20, x * 20);
    for (var i = 0; i < vals.length; i++) if (vals[i] >= x * (1 - 1e-9)) return vals[i];
    return vals[vals.length - 1];
  }

  // ---------- voltage divider ----------
  // Vout = Vin · R2 / (R1 + R2)
  function divider(vin, r1, r2) {
    need(typeof vin === 'number' && isFinite(vin), 'Enter Vin');
    need(pos(r1) && pos(r2), 'R1 and R2 must be positive');
    var total = r1 + r2, i = vin / total;
    return { vout: vin * r2 / total, ratio: r2 / total, current: i, power: vin * i };
  }

  // Pick R1/R2 from an E-series for a target Vout. Among pairs with R1+R2 between half and twice
  // `totalHint`, minimise the Vout error; ties go to the total closest to the hint.
  function designDivider(vin, vout, name, totalHint) {
    need(pos(vin), 'Vin must be positive');
    need(pos(vout) && vout < vin, 'Vout must be between 0 and Vin');
    totalHint = pos(totalHint) ? totalHint : 10e3;
    var ratio = vout / vin, best = null;
    var r2s = seriesValues(name, totalHint * ratio / 2.5, totalHint * ratio * 2.5);
    for (var i = 0; i < r2s.length; i++) {
      var r2 = r2s[i], ideal = r2 * (1 / ratio - 1);
      var near = SI.nearestE(ideal, name);
      if (!near) continue;
      // check the neighbours of the snapped value too: the best pair is not always the nearest R1
      var cands = seriesValues(name, near.value / 1.15, near.value * 1.15);
      for (var j = 0; j < cands.length; j++) {
        var r1 = cands[j], total = r1 + r2;
        if (total < totalHint / 2 || total > totalHint * 2) continue;
        var actual = vin * r2 / total, err = Math.abs(actual / vout - 1), spread = Math.abs(Math.log(total / totalHint));
        if (!best || err < best.err - 1e-12 || (Math.abs(err - best.err) <= 1e-12 && spread < best.spread)) {
          best = { r1: r1, r2: r2, vout: actual, err: err, spread: spread };
        }
      }
    }
    need(best, 'No standard pair found');
    return { r1: best.r1, r2: best.r2, vout: best.vout, errorPct: (best.vout / vout - 1) * 100, current: vin / (best.r1 + best.r2) };
  }

  // ---------- RC / LC ----------
  function rc(r, c) {
    need(pos(r) && pos(c), 'R and C must be positive');
    return { tau: r * c, fc: 1 / (TWO_PI * r * c) };
  }
  function lcResonance(l, c) {
    need(pos(l) && pos(c), 'L and C must be positive');
    return { f0: 1 / (TWO_PI * Math.sqrt(l * c)), z0: Math.sqrt(l / c) };
  }
  function reactanceC(f, c) { need(pos(f) && pos(c), 'f and C must be positive'); return 1 / (TWO_PI * f * c); }
  function reactanceL(f, l) { need(pos(f) && pos(l), 'f and L must be positive'); return TWO_PI * f * l; }

  // ---------- LED series resistor ----------
  function ledResistor(vs, vf, i, name) {
    need(pos(vs) && pos(vf) && pos(i), 'Enter supply, LED voltage and current');
    need(vs > vf, 'Supply must be higher than LED voltage');
    var exact = (vs - vf) / i, std = standardAtLeast(exact, name || 'E24'), actual = (vs - vf) / std;
    return { exact: exact, standard: std, current: actual, power: actual * actual * std, ledPower: actual * vf };
  }

  // ---------- Ohm's law: any two of V, I, R, P ----------
  function ohm(v, i, r, p) {
    var given = [v, i, r, p].filter(function (x) { return x != null; }).length;
    need(given === 2, 'Fill in exactly two values');
    if (v != null && i != null) { r = v / i; p = v * i; }
    else if (v != null && r != null) { i = v / r; p = v * v / r; }
    else if (v != null && p != null) { i = p / v; r = v * v / p; }
    else if (i != null && r != null) { v = i * r; p = i * i * r; }
    else if (i != null && p != null) { v = p / i; r = p / (i * i); }
    else { v = Math.sqrt(p * r); i = Math.sqrt(p / r); }
    [v, i, r, p].forEach(function (x) { need(isFinite(x) && !isNaN(x), 'Values out of range'); });
    return { v: v, i: i, r: r, p: p };
  }

  // ---------- solvers: one set of quantities, the empty ones are calculated ----------
  // Each solver takes an object with every quantity (null = unknown) and returns all of them,
  // plus `extra` derived values and, where useful, `note` per quantity.
  function count(o, keys) { return keys.filter(function (k) { return o[k] == null; }); }
  function onlyOne(v, keys, total) {
    var miss = count(v, keys);
    need(miss.length > 0, 'Clear the field you want to calculate');
    need(miss.length === 1, 'Leave only one field empty');
    return miss[0];
  }
  function positive(v, keys) { keys.forEach(function (k) { if (v[k] != null) need(v[k] > 0, 'Values must be positive'); }); }

  var SOLVERS = {
    divider: function (v, opts) {
      var keys = ['vin', 'r1', 'r2', 'vout'], miss = count(v, keys), o = { vin: v.vin, r1: v.r1, r2: v.r2, vout: v.vout }, note = {};
      positive(v, ['r1', 'r2']);
      need(miss.length > 0, 'Clear the field you want to calculate');
      if (miss.length === 2 && miss.indexOf('r1') >= 0 && miss.indexOf('r2') >= 0) {
        var d = designDivider(v.vin, v.vout, opts.series, opts.total);
        o.r1 = d.r1; o.r2 = d.r2;
        note.vout = 'You get ' + SI.format(d.vout, 4) + 'V (' + pctText(d.errorPct) + ') with ' + opts.series;
        note.r1 = opts.series + ' pair, R1 + R2 about ' + SI.format(opts.total || 10e3, 3) + 'Ω';
        o.actual = d.vout;
      } else {
        need(miss.length === 1, 'Leave one field empty, or both R1 and R2 to pick a pair');
        var m = miss[0];
        if (m === 'vout') o.vout = v.vin * v.r2 / (v.r1 + v.r2);
        else if (m === 'vin') { need(v.vout !== 0, 'Vout must not be 0'); o.vin = v.vout * (v.r1 + v.r2) / v.r2; }
        else if (m === 'r1') { need(v.vin > v.vout && v.vout > 0, 'Vout must be between 0 and Vin'); o.r1 = v.r2 * (v.vin / v.vout - 1); }
        else { need(v.vin > v.vout && v.vout > 0, 'Vout must be between 0 and Vin'); o.r2 = v.r1 * v.vout / (v.vin - v.vout); }
        if (m === 'r1' || m === 'r2') {
          var std = SI.nearestE(o[m], opts.series), r1 = m === 'r1' ? std.value : o.r1, r2 = m === 'r2' ? std.value : o.r2;
          note[m] = opts.series + ': ' + std.label + 'Ω gives ' + SI.format(o.vin * r2 / (r1 + r2), 4) + 'V';
        }
      }
      var i = o.vin / (o.r1 + o.r2);
      o.extra = [['Current', i, 'A'], ['Power', o.vin * i, 'W'], ['Ratio Vout/Vin', o.r2 / (o.r1 + o.r2), '']];
      o.note = note; o.solved = miss;
      return o;
    },
    rc: function (v) {
      var m = onlyOne(v, ['r', 'c', 'fc']), o = { r: v.r, c: v.c, fc: v.fc };
      positive(v, ['r', 'c', 'fc']);
      if (m === 'fc') o.fc = 1 / (TWO_PI * v.r * v.c);
      else if (m === 'r') o.r = 1 / (TWO_PI * v.fc * v.c);
      else o.c = 1 / (TWO_PI * v.fc * v.r);
      o.extra = [['Time constant τ = RC', o.r * o.c, 's']]; o.solved = [m]; o.note = {};
      return o;
    },
    lc: function (v) {
      var m = onlyOne(v, ['l', 'c', 'f0']), o = { l: v.l, c: v.c, f0: v.f0 }, w2;
      positive(v, ['l', 'c', 'f0']);
      if (m === 'f0') o.f0 = 1 / (TWO_PI * Math.sqrt(v.l * v.c));
      else { w2 = Math.pow(TWO_PI * v.f0, 2); if (m === 'l') o.l = 1 / (w2 * v.c); else o.c = 1 / (w2 * v.l); }
      o.extra = [['Impedance √(L/C)', Math.sqrt(o.l / o.c), 'Ω']]; o.solved = [m]; o.note = {};
      return o;
    },
    xc: function (v) {
      var m = onlyOne(v, ['f', 'c', 'x']), o = { f: v.f, c: v.c, x: v.x };
      positive(v, ['f', 'c', 'x']);
      if (m === 'x') o.x = 1 / (TWO_PI * v.f * v.c);
      else if (m === 'c') o.c = 1 / (TWO_PI * v.f * v.x);
      else o.f = 1 / (TWO_PI * v.c * v.x);
      o.extra = []; o.solved = [m]; o.note = {};
      return o;
    },
    xl: function (v) {
      var m = onlyOne(v, ['f', 'l', 'x']), o = { f: v.f, l: v.l, x: v.x };
      positive(v, ['f', 'l', 'x']);
      if (m === 'x') o.x = TWO_PI * v.f * v.l;
      else if (m === 'l') o.l = v.x / (TWO_PI * v.f);
      else o.f = v.x / (TWO_PI * v.l);
      o.extra = []; o.solved = [m]; o.note = {};
      return o;
    },
    led: function (v, opts) {
      var m = onlyOne(v, ['vs', 'vf', 'i', 'r']), o = { vs: v.vs, vf: v.vf, i: v.i, r: v.r }, note = {};
      positive(v, ['vs', 'vf', 'i', 'r']);
      if (m === 'r') { need(v.vs > v.vf, 'Supply must be higher than LED voltage'); o.r = (v.vs - v.vf) / v.i; }
      else if (m === 'i') { need(v.vs > v.vf, 'Supply must be higher than LED voltage'); o.i = (v.vs - v.vf) / v.r; }
      else if (m === 'vs') o.vs = v.vf + v.i * v.r;
      else { o.vf = v.vs - v.i * v.r; need(o.vf > 0, 'Current times R is more than the supply'); }
      if (m === 'r') {
        var std = standardAtLeast(o.r, opts.series), ia = (o.vs - o.vf) / std;
        note.r = opts.series + ' rounded up: ' + SI.format(std, 3) + 'Ω, current ' + SI.format(ia, 4) + 'A';
      }
      o.extra = [['Resistor power', o.i * o.i * o.r, 'W'], ['LED power', o.i * o.vf, 'W']];
      o.solved = [m]; o.note = note;
      return o;
    },
    ohm: function (v) {
      var miss = count(v, ['v', 'i', 'r', 'p']);
      need(miss.length > 0, 'Clear the fields you want to calculate');
      need(miss.length === 2, 'Fill in exactly two values');
      var x = ohm(v.v, v.i, v.r, v.p);
      x.extra = []; x.solved = miss; x.note = {};
      return x;
    }
  };

  // ---------- generic one-empty-field formulas ----------
  // fn(values) gives `out` from the inputs. A missing input is found numerically: scan x over 1e-24 … 1e24 on a
  // log grid for a sign change of fn − target, then bisect in log space. Works for formulas monotonic in each input.
  function copy(o) { var r = {}; for (var k in o) r[k] = o[k]; return r; }
  function invert(fn, v, key, target) {
    function g(x) { var w = copy(v); w[key] = x; return fn(w) - target; }
    var px = 1e-24, py = g(px);
    for (var e = -23.75; e <= 24.0001; e += 0.25) {
      var x = Math.pow(10, e), y = g(x);
      if (isFinite(py) && isFinite(y) && (py === 0 || py * y <= 0)) {
        if (py === 0) return px;
        var lo = Math.log(px), hi = Math.log(x), ylo = py;
        for (var i = 0; i < 200; i++) {
          var mid = (lo + hi) / 2, ym = g(Math.exp(mid));
          if (ym === 0) return Math.exp(mid);
          if (ylo * ym < 0) hi = mid; else { lo = mid; ylo = ym; }
        }
        return Math.exp((lo + hi) / 2);
      }
      px = x; py = y;
    }
    throw new ToolError('No value gives that result. Check the numbers');
  }
  // spec: { keys: inputs, out, fn, check?(v, missing), verify?(result), extra?(o) → rows, notes?(o, opts) → { key: text }, signed?: [keys] }
  function formula(spec) {
    var all = spec.keys.concat([spec.out]);
    return function (v, opts) {
      var m = onlyOne(v, all), o = {};
      positive(v, all.filter(function (k) { return !spec.signed || spec.signed.indexOf(k) < 0; }));
      all.forEach(function (k) { o[k] = v[k]; });
      if (spec.check) spec.check(v, m);
      o[m] = m === spec.out ? spec.fn(o) : invert(spec.fn, o, m, v[spec.out]);
      need(isFinite(o[m]), 'Values out of range');
      if (spec.verify) spec.verify(o);
      o.extra = spec.extra ? spec.extra(o) : []; o.note = spec.notes ? spec.notes(o, opts || {}, m) : {}; o.solved = [m];
      return o;
    };
  }

  // ---------- resistor ratios: op-amp gain, regulator feedback ----------
  // Pick a, b from a series so that errFn(a, b) (relative output error) is smallest; b stays near `base`.
  function pickRatio(ratio, name, base, errFn) {
    need(pos(ratio), 'Ratio must be positive');
    var best = null, bs = seriesValues(name, base / 3.2, base * 3.2);
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i], near = SI.nearestE(ratio * b, name);
      var cands = seriesValues(name, near.value / 1.15, near.value * 1.15);
      for (var j = 0; j < cands.length; j++) {
        var a = cands[j], err = Math.abs(errFn(a, b)), spread = Math.abs(Math.log(b / base));
        if (!best || err < best.err - 1e-12 || (Math.abs(err - best.err) <= 1e-12 && spread < best.spread)) best = { a: a, b: b, err: err, spread: spread };
      }
    }
    return { a: best.a, b: best.b };
  }
  // k: { a, b, out, more?: [keys], ratio(out, o) → a/b, value(ratio, o) → out, solveMore?(o, key), base, check?(o) }
  function ratioTool(k) {
    return function (v, opts) {
      var keys = [k.a, k.b, k.out].concat(k.more || []), miss = count(v, keys), o = {}, note = {}, series = opts.series;
      keys.forEach(function (x) { o[x] = v[x]; });
      positive(v, keys);
      need(miss.length > 0, 'Clear the field you want to calculate');
      function outText(val) { return k.fmt ? k.fmt(val) : SI.format(val, 4); }
      if (miss.length === 2 && miss.indexOf(k.a) >= 0 && miss.indexOf(k.b) >= 0) {
        var r = k.ratio(o[k.out], o);
        need(pos(r) && isFinite(r), k.rangeMsg);
        var p = pickRatio(r, series, k.base, function (a, b) { return k.value(a / b, o) / o[k.out] - 1; });
        o[k.a] = p.a; o[k.b] = p.b;
        var got = k.value(p.a / p.b, o);
        note[k.out] = 'You get ' + outText(got) + ' (' + pctText((got / o[k.out] - 1) * 100) + ') with ' + series;
        note[k.a] = series + ' pair';
      } else {
        need(miss.length === 1, 'Leave one field empty, or both resistors to pick a pair');
        var m = miss[0];
        if (m === k.out) o[k.out] = k.value(o[k.a] / o[k.b], o);
        else if (m === k.a || m === k.b) {
          var rr = k.ratio(o[k.out], o);
          need(pos(rr) && isFinite(rr), k.rangeMsg);
          o[m] = m === k.a ? rr * o[k.b] : o[k.a] / rr;
          var std = SI.nearestE(o[m], series), ra = m === k.a ? std.value : o[k.a], rb = m === k.b ? std.value : o[k.b];
          note[m] = series + ': ' + std.label + 'Ω gives ' + outText(k.value(ra / rb, o));
        } else o[m] = k.solveMore(o, m);
      }
      need(isFinite(o[miss[0]]), 'Values out of range');
      o.extra = k.extra ? k.extra(o) : []; o.note = note; o.solved = miss;
      return o;
    };
  }

  // ---------- two standard resistors for an exact value ----------
  // Best series (a + b) and parallel (a ∥ b) pairs from a series, sorted by error. Returns { single, series: [], parallel: [] }.
  function matchPair(target, name, count) {
    need(pos(target), 'Enter the resistance you need');
    count = count || 3;
    var single = SI.nearestE(target, name), ser = [], par = [], seen = {};
    function add(list, a, b, value, kind) {
      var key = kind + Math.min(a, b) + '/' + Math.max(a, b);
      if (seen[key]) return; seen[key] = 1;
      list.push({ a: Math.max(a, b), b: Math.min(a, b), value: value, errorPct: (value / target - 1) * 100 });
    }
    // series: the larger value a in [target/2, target), b = target − a
    seriesValues(name, target / 2, target).forEach(function (a) {
      var rest = target - a;
      if (rest <= target * 1e-4) return;
      var near = SI.nearestE(rest, name);
      seriesValues(name, near.value / 1.15, near.value * 1.15).forEach(function (b) { add(ser, a, b, a + b, 's'); });
    });
    // parallel: the smaller value a in (target, 2·target], b = a·target / (a − target)
    seriesValues(name, target, target * 2).forEach(function (a) {
      if (a <= target * (1 + 1e-4)) return;
      var near = SI.nearestE(a * target / (a - target), name);
      seriesValues(name, near.value / 1.15, near.value * 1.15).forEach(function (b) { add(par, a, b, a * b / (a + b), 'p'); });
    });
    function sort(l) { return l.sort(function (x, y) { return Math.abs(x.errorPct) - Math.abs(y.errorPct); }).slice(0, count); }
    return { single: single, series: sort(ser), parallel: sort(par) };
  }

  var LN2 = Math.LN2, LN3 = Math.log(3), C0 = 299792458;
  function pct(x) { return x * 100; }

  var MORE = {
    rl: formula({ keys: ['r', 'l'], out: 'fc', fn: function (o) { return o.r / (TWO_PI * o.l); },
      extra: function (o) { return [['Time constant τ = L/R', o.l / o.r, 's']]; } }),
    rccharge: formula({ keys: ['r', 'c', 'vs', 't'], out: 'v', fn: function (o) { return o.vs * (1 - Math.exp(-o.t / (o.r * o.c))); },
      check: function (v, m) { if (v.v != null && v.vs != null) need(v.v < v.vs, 'V(t) must be below Vs'); },
      extra: function (o) { var tau = o.r * o.c; return [['V(t) / Vs', pct(o.v / o.vs), '%'], ['τ = RC (63 %)', tau, 's'], ['90 % at 2.3τ', tau * Math.log(10), 's'], ['99 % at 4.6τ', tau * Math.log(100), 's']]; } }),
    rcdischarge: formula({ keys: ['r', 'c', 'v0', 't'], out: 'v', fn: function (o) { return o.v0 * Math.exp(-o.t / (o.r * o.c)); },
      check: function (v, m) { if (v.v != null && v.v0 != null) need(v.v < v.v0, 'V(t) must be below V0'); },
      extra: function (o) { var tau = o.r * o.c; return [['V(t) / V0', pct(o.v / o.v0), '%'], ['τ = RC (37 % left)', tau, 's'], ['10 % left at 2.3τ', tau * Math.log(10), 's'], ['1 % left at 4.6τ', tau * Math.log(100), 's']]; } }),
    noninv: ratioTool({ a: 'rf', b: 'rg', out: 'gain', base: 10e3, rangeMsg: 'Gain must be more than 1',
      ratio: function (g) { return g - 1; }, value: function (r) { return 1 + r; }, fmt: function (g) { return String(Number(g.toPrecision(4))) + '×'; },
      extra: function (o) { return [['Gain in dB', 20 * Math.log10(o.gain), 'dB']]; } }),
    inv: ratioTool({ a: 'rf', b: 'rin', out: 'gain', base: 10e3, rangeMsg: 'Gain must be positive',
      ratio: function (g) { return g; }, value: function (r) { return r; }, fmt: function (g) { return '−' + String(Number(g.toPrecision(4))) + '×'; },
      extra: function (o) { return [['Gain in dB', 20 * Math.log10(o.gain), 'dB'], ['Input impedance = Rin', o.rin, 'Ω']]; } }),
    reg: ratioTool({ a: 'r2', b: 'r1', out: 'vout', more: ['vref'], base: 240, rangeMsg: 'Vout must be above Vref',
      ratio: function (vout, o) { return vout / o.vref - 1; }, value: function (r, o) { return o.vref * (1 + r); },
      fmt: function (x) { return SI.format(x, 4) + 'V'; },
      solveMore: function (o) { return o.vout / (1 + o.r2 / o.r1); },
      extra: function (o) { return [['Divider current Vref/R1', o.vref / o.r1, 'A']]; } }),
    astable: formula({ keys: ['r1', 'r2', 'c'], out: 'f', fn: function (o) { return 1 / (LN2 * (o.r1 + 2 * o.r2) * o.c); },
      extra: function (o) {
        var th = LN2 * (o.r1 + o.r2) * o.c, tl = LN2 * o.r2 * o.c;
        return [['Duty cycle', pct(th / (th + tl)), '%'], ['High time', th, 's'], ['Low time', tl, 's'], ['Period', th + tl, 's']];
      } }),
    mono: formula({ keys: ['r', 'c'], out: 't', fn: function (o) { return LN3 * o.r * o.c; } }),
    battery: formula({ keys: ['cap', 'use', 'i'], out: 'hours', fn: function (o) { return o.cap * o.use / 100 / o.i; },
      check: function (v) { if (v.use != null) need(v.use <= 100, 'Usable capacity is at most 100 %'); },
      verify: function (o) { need(o.use <= 100 * (1 + 1e-9), 'This runtime needs more than 100 % of the capacity'); },
      extra: function (o) { return [['Runtime in days', o.hours / 24, 'd'], ['Energy at 3.7 V', o.cap * 3.7, 'Wh']]; } }),
    wavelength: formula({ keys: ['f', 'vf'], out: 'lambda', fn: function (o) { return C0 * o.vf / o.f; },
      check: function (v) { if (v.vf != null) need(v.vf <= 1, 'Velocity factor is at most 1'); },
      verify: function (o) { need(o.vf <= 1 + 1e-9, 'This wavelength needs a velocity factor above 1. Check f and λ'); },
      extra: function (o) { return [['λ / 2', o.lambda / 2, 'm'], ['λ / 4', o.lambda / 4, 'm'], ['Period 1/f', 1 / o.f, 's']]; } }),
    // IPC-2141A surface microstrip: Z0 = 87/√(εr + 1.41) · ln(5.98h / (0.8w + t))
    microstrip: formula({ keys: ['w', 'h', 't', 'er'], out: 'z0',
      fn: function (o) { return 87 / Math.sqrt(o.er + 1.41) * Math.log(5.98 * o.h / (0.8 * o.w + o.t)); },
      verify: function (o) { need(o.z0 > 0, 'The trace is too wide for this height: the formula gives no impedance'); },
      extra: function (o) { return [['Delay per 10 mm', 0.01 * 3.336e-9 * Math.sqrt(0.475 * o.er + 0.67), 's'], ['w / h', o.w / o.h, '']]; },
      notes: function (o) { var r = o.w / o.h; return r < 0.1 || r > 2 ? { z0: 'Formula is accurate for w/h 0.1 to 2; this is ' + Number(r.toPrecision(2)) } : {}; } }),
    adc: function (v) {
      var m = onlyOne(v, ['vref', 'bits', 'lsb']), o = { vref: v.vref, bits: v.bits, lsb: v.lsb }, note = {};
      positive(v, ['vref', 'bits', 'lsb']);
      if (v.bits != null) need(v.bits === Math.round(v.bits) && v.bits <= 64, 'Bits must be a whole number up to 64');
      if (m === 'lsb') o.lsb = o.vref / Math.pow(2, o.bits);
      else if (m === 'vref') o.vref = o.lsb * Math.pow(2, o.bits);
      else {
        var exact = Math.log2(o.vref / o.lsb);
        need(exact > 0, 'LSB must be smaller than Vref');
        o.bits = Math.ceil(exact - 1e-9);
        note.bits = 'At least ' + Number(exact.toPrecision(4)) + ' bits; ' + o.bits + ' bits give LSB ' + SI.format(o.vref / Math.pow(2, o.bits), 4) + 'V';
      }
      var n = o.bits;
      o.extra = [['Levels 2ᴺ', Math.pow(2, n), ''], ['Ideal SNR 6.02N + 1.76', 6.02 * n + 1.76, 'dB'], ['Full scale − 1 LSB', o.vref - o.vref / Math.pow(2, n), 'V']];
      o.note = note; o.solved = [m];
      return o;
    },
    adccode: function (v) {
      var m = onlyOne(v, ['vref', 'bits', 'vin', 'code']), o = { vref: v.vref, bits: v.bits, vin: v.vin, code: v.code }, note = {};
      positive(v, ['vref', 'bits']);
      if (v.bits != null) need(v.bits === Math.round(v.bits) && v.bits <= 53, 'Bits must be a whole number up to 53');
      if (v.vin != null) need(v.vin >= 0, 'Vin must not be negative');
      if (v.code != null) need(v.code >= 0 && v.code === Math.round(v.code), 'Code must be a whole number');
      if (m === 'code') {
        need(o.vin <= o.vref, 'Vin must not exceed Vref');
        o.code = Math.min(Math.floor(o.vin / o.vref * Math.pow(2, o.bits) + 1e-9), Math.pow(2, o.bits) - 1);
      } else if (m === 'vin') {
        need(o.code < Math.pow(2, o.bits), 'Code must be below 2ᴺ');
        o.vin = o.code * o.vref / Math.pow(2, o.bits);
      } else if (m === 'vref') {
        need(o.code > 0, 'Code must be above 0');
        o.vref = o.vin * Math.pow(2, o.bits) / o.code;
      } else {
        need(o.code > 0 && o.vin > 0, 'Vin and code must be above 0');
        o.bits = Math.max(1, Math.round(Math.log2(o.code * o.vref / o.vin)));
      }
      var lsb = o.vref / Math.pow(2, o.bits);
      o.extra = [['Code in hex', o.code, 'hex'], ['Code in binary', o.code, 'bin'], ['LSB', lsb, 'V']];
      o.note = note; o.solved = [m];
      return o;
    },
    match: function (v, opts) {
      need(v.target != null, 'Enter the resistance you need');
      var series = opts.series, r = matchPair(v.target, series, 3), extra = [];
      function lab(a, b, op) { return SI.format(a, 3) + ' ' + op + ' ' + SI.format(b, 3); }
      extra.push(['One ' + series + ' value', r.single.value, 'Ω', pctText(r.single.errorPct)]);
      r.series.forEach(function (p) { extra.push(['Series ' + lab(p.a, p.b, '+'), p.value, 'Ω', pctText(p.errorPct)]); });
      r.parallel.forEach(function (p) { extra.push(['Parallel ' + lab(p.a, p.b, '∥'), p.value, 'Ω', pctText(p.errorPct)]); });
      return { target: v.target, extra: extra, note: {}, solved: [], title: 'Pairs from ' + series };
    }
  };
  for (var mk in MORE) SOLVERS[mk] = MORE[mk];
  function pctText(p) { return Math.abs(p) < 0.005 ? 'exact' : (p >= 0 ? '+' : '−') + Math.abs(p).toFixed(2) + '%'; }
  function solve(id, values, opts) { return SOLVERS[id](values, opts || { series: 'E24' }); }

  return {
    divider: divider, designDivider: designDivider, rc: rc, lcResonance: lcResonance,
    reactanceC: reactanceC, reactanceL: reactanceL, ledResistor: ledResistor, ohm: ohm,
    seriesValues: seriesValues, standardAtLeast: standardAtLeast, ToolError: ToolError, solve: solve,
    invert: invert, pickRatio: pickRatio, matchPair: matchPair
  };
});
