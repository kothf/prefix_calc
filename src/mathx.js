// PrefixCalc Math mode core: real expressions in x (and named variables), equation solver, integral, derivative,
// statistics with linear regression, tolerance analysis, matrices and linear systems, plot sampling.
// Pure functions, no DOM. Depends on si.js (number formatting). Browser: window.MATHX, Node: module.exports.
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./si.js'));
  else root.MATHX = factory(root.SI);
})(this, function (SI) {
  'use strict';

  function MathError(message, pos) { this.message = message; this.pos = pos; }
  MathError.prototype = Object.create(Error.prototype);
  function need(c, m) { if (!c) throw new MathError(m); }

  // ---------- expressions ----------
  var PREFIX = { f: -15, p: -12, n: -9, u: -6, 'µ': -6, 'μ': -6, m: -3, k: 3, K: 3, M: 6, G: 9, T: 12 };
  var FUNCS = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, exp: Math.exp, ln: Math.log, log: Math.log10, log2: Math.log2,
    sqrt: Math.sqrt, abs: Math.abs, cbrt: Math.cbrt, floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign
  };
  var CONSTS = { 'π': Math.PI, pi: Math.PI, e: Math.E };

  function tokenize(src) {
    var s = String(src).replace(/[×∙⋅·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/∥/g, '||').replace(/²/g, '^2').replace(/³/g, '^3').replace(/√/g, ' sqrt ').replace(/,/g, '.');
    var t = [], i = 0, n = s.length, m;
    while (i < n) {
      var c = s[i];
      if (c === ' ') { i++; continue; }
      if (c === '|' && s[i + 1] === '|') { t.push({ op: '||', pos: i }); i += 2; continue; }
      if ('+-*/^()'.indexOf(c) >= 0) { t.push({ op: c, pos: i }); i++; continue; }
      if ((m = s.slice(i).match(/^(\d+)([fpnuµμmkKMGTRr])(\d+)/))) {      // RKM: 4k7
        var ex = /[Rr]/.test(m[2]) ? 0 : PREFIX[m[2]];
        t.push({ num: parseFloat(m[1] + '.' + m[3]) * Math.pow(10, ex), pos: i }); i += m[0].length; continue;
      }
      if ((m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/))) {
        var v = parseFloat(m[0]), j = i + m[0].length;
        var pm = s.slice(j).match(/^ ?([fpnuµμmkKMGT])(?![A-Za-z0-9_µμ])/);
        if (pm) { v *= Math.pow(10, PREFIX[pm[1]]); j += pm[0].length; }
        t.push({ num: v, pos: i }); i = j; continue;
      }
      if (c === 'π') { t.push({ id: c, pos: i }); i++; continue; } // 2πx is 2·π·x, not a name
      if ((m = s.slice(i).match(/^[A-Za-zµμ_][A-Za-z0-9_]*/))) { t.push({ id: m[0], pos: i }); i += m[0].length; continue; }
      throw new MathError('Unknown symbol ' + c, i);
    }
    return t;
  }

  // Parse to a tree. Precedence: + −  <  × ÷ implicit  <  ∥  <  unary −  <  ^ (right)  <  function, ( ), numbers.
  // Names: x and any variable listed in `vars`; functions FUNCS; constants π, e.
  function parse(src, vars) {
    var t = tokenize(src), p = 0;
    vars = vars || ['x'];
    need(t.length, 'Enter an expression');
    function at(op) { return t[p] && t[p].op === op; }
    function starts() { var k = t[p]; return k && (k.num != null || k.id || k.op === '('); }
    function expr() {
      var a = term();
      while (at('+') || at('-')) { var o = t[p++].op; a = { op: o, a: a, b: term() }; }
      return a;
    }
    function term() {
      var a = par();
      for (;;) {
        if (at('*') || at('/')) { var o = t[p++].op; a = { op: o, a: a, b: par() }; }
        else if (starts()) a = { op: '*', a: a, b: par() };
        else return a;
      }
    }
    function par() {
      var a = unary();
      while (at('||')) { p++; a = { op: '||', a: a, b: unary() }; }
      return a;
    }
    function unary() {
      if (at('-')) { p++; return { op: 'neg', a: unary() }; }
      if (at('+')) { p++; return unary(); }
      return power();
    }
    function power() {
      var b = primary();
      if (at('^')) { p++; return { op: '^', a: b, b: unary() }; }
      return b;
    }
    function primary() {
      var k = t[p];
      if (!k) throw new MathError('Incomplete expression', String(src).length);
      if (k.num != null) { p++; return { num: k.num }; }
      if (k.op === '(') {
        p++; var v = expr();
        if (at(')')) p++; else if (p < t.length) throw new MathError('Expected )', t[p].pos);
        return v;
      }
      if (k.id) {
        p++;
        if (FUNCS.hasOwnProperty(k.id)) {
          need(at('(') || starts(), k.id + ' needs an argument');
          var arg = at('(') ? primary() : power();
          return { fn: k.id, a: arg };
        }
        if (vars.indexOf(k.id) >= 0) return { v: k.id };
        if (CONSTS.hasOwnProperty(k.id)) return { num: CONSTS[k.id], c: k.id === 'pi' ? 'π' : k.id };
        throw new MathError('Unknown name ' + k.id + (vars.length ? '; use ' + vars.join(', ') : ''), k.pos);
      }
      throw new MathError('Unexpected ' + k.op, k.pos);
    }
    var tree = expr();
    if (p < t.length) throw new MathError(at(')') ? 'Extra )' : 'Unexpected ' + (t[p].op || t[p].id || 'number'), t[p].pos);
    return tree;
  }
  function run(n, env) {
    if (n.num != null) return n.num;
    if (n.v) return env[n.v];
    if (n.fn) return FUNCS[n.fn](run(n.a, env));
    var a = run(n.a, env);
    switch (n.op) {
      case 'neg': return -a;
      case '+': return a + run(n.b, env);
      case '-': return a - run(n.b, env);
      case '*': return a * run(n.b, env);
      case '/': return a / run(n.b, env);
      case '^': return Math.pow(a, run(n.b, env));
      case '||': { var b = run(n.b, env); return a === 0 || b === 0 ? 0 : a * b / (a + b); }
    }
    return NaN;
  }
  // compile('x^2 + 1') → f(x); compile(src, ['a', 'b']) → f({ a, b })
  function compile(src, vars) {
    var tree = parse(src, vars || ['x']);
    if (!vars) return function (x) { return run(tree, { x: x }); };
    return function (env) { return run(tree, env); };
  }
  function value(src) { var v = run(parse(src, []), {}); need(isFinite(v), 'Out of range'); return v; }

  // ---------- solver ----------
  // "lhs = rhs" or "expr" (= 0). Scan [a, b] on a grid, refine sign changes with bisection + secant.
  function equation(src) {
    var parts = String(src).split('=');
    need(parts.length <= 2, 'Use one = sign');
    var l = compile(parts[0]), r = parts.length === 2 ? compile(parts[1]) : function () { return 0; };
    return function (x) { return l(x) - r(x); };
  }
  function refine(f, a, b, fa) {
    for (var i = 0; i < 200; i++) {
      var m = (a + b) / 2, fm = f(m);
      if (fm === 0 || Math.abs(b - a) <= 1e-15 * Math.max(1, Math.abs(m))) return m;
      if ((fa < 0) === (fm < 0)) { a = m; fa = fm; } else b = m;
    }
    return (a + b) / 2;
  }
  function solve(src, from, to, steps) {
    var f = equation(src);
    need(isFinite(from) && isFinite(to) && to > from, 'Range: "from" must be below "to"');
    steps = steps || 20000;
    var roots = [], h = (to - from) / steps, xa = from, fa = f(xa);
    function add(x) {
      var y = f(x), scale = Math.max(1, Math.abs(x));
      if (!isFinite(y)) return;
      // reject poles: a sign change where |f| grows instead of vanishing
      var near = Math.abs(f(x + 1e-7 * scale)) + Math.abs(f(x - 1e-7 * scale));
      if (Math.abs(y) > 1e-6 * Math.max(1, near) && Math.abs(y) > 1e-9) return;
      for (var i = 0; i < roots.length; i++) if (Math.abs(roots[i] - x) <= 1e-9 * scale) return;
      roots.push(x);
    }
    // f touches zero without changing sign (double root): |f| has a minimum between a and c
    function touch(a, m, c, fa, fc) {
      function slope(x) { var d = (c - a) / 8; return 8 * (f(x + d) - f(x - d)) - (f(x + 2 * d) - f(x - 2 * d)); }
      var lo = a, hi = c, slo = slope(a), g = (Math.sqrt(5) - 1) / 2, i;
      for (i = 0; i < 60; i++) { var mid = (lo + hi) / 2, sm = slope(mid); if ((sm < 0) === (slo < 0)) lo = mid; else hi = mid; }
      var r = (lo + hi) / 2;
      // corner such as |x − 1|: golden-section search on |f|
      lo = a; hi = c;
      for (i = 0; i < 80; i++) { var p = hi - g * (hi - lo), q = lo + g * (hi - lo); if (Math.abs(f(p)) < Math.abs(f(q))) hi = q; else lo = p; }
      var tol = 1e-7 * Math.max(Math.abs(fa), Math.abs(fc)), r2 = (lo + hi) / 2;
      if (!(Math.abs(f(r)) <= tol)) r = r2;
      if (!(Math.abs(f(r)) <= tol)) return;
      for (i = 0; i < roots.length; i++) if (Math.abs(roots[i] - r) <= h) return;
      roots.push(r);
    }
    var xz = NaN, fz = NaN; // the point before xa
    if (fa === 0) add(xa);
    for (var k = 1; k <= steps && roots.length < 20; k++) {
      var xb = from + k * h, fb = f(xb);
      if (fb === 0) add(xb);
      else if (isFinite(fa) && isFinite(fb) && fa !== 0 && (fa < 0) !== (fb < 0)) add(refine(f, xa, xb, fa));
      else if (fa !== 0 && fz !== 0 && isFinite(fz) && isFinite(fb) && (fz < 0) === (fa < 0) && (fa < 0) === (fb < 0) &&
        Math.abs(fa) <= Math.abs(fz) && Math.abs(fa) <= Math.abs(fb) && Math.abs(fz) + Math.abs(fb) > 2 * Math.abs(fa)) touch(xz, xa, xb, fz, fb);
      xz = xa; fz = fa; xa = xb; fa = fb;
    }
    roots.sort(function (a, b) { return a - b; });
    return roots.map(function (x) { return Math.abs(x) < 1e-12 * Math.max(Math.abs(from), Math.abs(to)) ? 0 : x; });
  }

  // ---------- calculus ----------
  // Adaptive Simpson with Richardson correction, on many uneven panels: a coarse even grid can miss a narrow peak
  // or land on every zero of a periodic function and return 0.
  var PANELS = 400;
  function integrate(src, a, b, tol) {
    var f = typeof src === 'function' ? src : compile(src);
    need(isFinite(a) && isFinite(b), 'Limits must be numbers');
    if (a === b) return 0;
    tol = tol || 1e-10;
    var calls = 0, scale = 0, open = 0;
    function simpson(a, fa, b, fb) { var m = (a + b) / 2, fm = f(m); calls++; return { m: m, fm: fm, s: (b - a) / 6 * (fa + 4 * fm + fb) }; }
    function rec(a, fa, b, fb, whole, eps, depth) {
      var l = simpson(a, fa, whole.m, whole.fm), r = simpson(whole.m, whole.fm, b, fb), d = l.s + r.s - whole.s;
      if (Math.abs(d) <= 15 * eps) return l.s + r.s + d / 15;
      if (depth <= 0 || calls > 400000) { open += Math.abs(d); return l.s + r.s + d / 15; }
      return rec(a, fa, whole.m, whole.fm, l, eps / 2, depth - 1) + rec(whole.m, whole.fm, b, fb, r, eps / 2, depth - 1);
    }
    var fa = f(a), fb = f(b);
    need(isFinite(fa) && isFinite(fb), 'The function is not defined at a limit');
    var xs = [a], fs = [fa], ws = [], i;
    for (i = 1; i < PANELS; i++) { xs.push(a + (b - a) * (i + 0.3 * Math.sin(i * 1.7)) / PANELS); fs.push(f(xs[i])); }
    xs.push(b); fs.push(fb);
    for (i = 0; i < PANELS; i++) { ws.push(simpson(xs[i], fs[i], xs[i + 1], fs[i + 1])); scale += Math.abs(ws[i].s); }
    need(isFinite(scale), 'The integral does not converge');
    var v = 0;
    for (i = 0; i < PANELS; i++) v += rec(xs[i], fs[i], xs[i + 1], fs[i + 1], ws[i], Math.max(tol * scale / 20, 1e-300), 45);
    // what is still changing at the smallest step means a pole inside the range
    need(isFinite(v) && open <= 1e-6 * Math.max(scale, Math.abs(v)), 'The integral does not converge');
    return Math.abs(v) < 1e-14 * scale ? 0 : v;
  }
  // Central differences with Richardson extrapolation; order 1 or 2. Several first steps are tried and the one whose
  // extrapolation settles best wins, so points near a pole or an edge of the domain work too.
  function derivative(src, x, order) {
    var f = typeof src === 'function' ? src : compile(src);
    order = order || 1;
    var fx = f(x), size = Math.max(1, Math.abs(x)), best = null;
    need(isFinite(fx), 'Not differentiable here');
    function d(h) { return order === 1 ? (f(x + h) - f(x - h)) / (2 * h) : (f(x + h) - 2 * fx + f(x - h)) / (h * h); }
    // corner or jump: the gap between the one-sided slopes does not shrink with the step
    function gap(h) { return Math.abs((f(x + h) - fx) / h - (fx - f(x - h)) / h); }
    var g1 = gap(1e-5 * size), g2 = gap(1e-6 * size), sl = Math.abs(d(1e-5 * size));
    need(!(g2 > 0.5 * g1 && g2 > 1e-3 * Math.max(1, order === 1 ? sl : 1)), 'Not differentiable here');
    [1e-2 * size, 0.1 * Math.abs(x), 1e-2 * Math.abs(x)].forEach(function (h) {
      if (!h) return;
      var T = [];
      for (var i = 0; i < 6; i++) {
        T[i] = [d(h)];
        for (var j = 1; j <= i; j++) { var p = Math.pow(4, j); T[i][j] = (p * T[i][j - 1] - T[i - 1][j - 1]) / (p - 1); }
        h /= 2;
      }
      var v = T[5][5], e = Math.abs(v - T[4][4]);
      if (isFinite(v) && isFinite(e) && (!best || e < best.e)) best = { v: v, e: e };
    });
    need(best, 'Not differentiable here');
    return Math.abs(best.v) < 1e-12 * Math.max(1, Math.abs(fx)) ? 0 : best.v;
  }

  // ---------- statistics ----------
  // "1, 2.2k, 3n" or one value per line; numbers accept SI prefixes and RKM.
  function parseList(text) {
    return String(text).split(/[\s;,]+/).map(function (s) { return s.trim(); }).filter(Boolean).map(function (s) {
      var v; try { v = value(s); } catch (e) { throw new MathError('Not a number: ' + s); }
      return v;
    });
  }
  function stats(xs) {
    need(xs.length > 0, 'Enter at least one value');
    var n = xs.length, sum = 0, sum2 = 0, min = Infinity, max = -Infinity;
    xs.forEach(function (x) { sum += x; sum2 += x * x; if (x < min) min = x; if (x > max) max = x; });
    var mean = sum / n, ss = 0;
    xs.forEach(function (x) { ss += (x - mean) * (x - mean); });
    var sorted = xs.slice().sort(function (a, b) { return a - b; });
    var median = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
    var o = { n: n, sum: sum, sum2: sum2, mean: mean, median: median, min: min, max: max, range: max - min,
      sigma: Math.sqrt(ss / n), s: n > 1 ? Math.sqrt(ss / (n - 1)) : NaN };
    o.cv = mean !== 0 ? o.s / Math.abs(mean) * 100 : NaN;
    o.rms = Math.sqrt(sum2 / n);
    return o;
  }
  // Least squares y = a + b·x, with correlation r.
  function regression(xs, ys) {
    need(xs.length === ys.length, 'x and y need the same number of values');
    need(xs.length >= 2, 'Enter at least two points');
    var n = xs.length, mx = 0, my = 0, sxx = 0, syy = 0, sxy = 0, i;
    function flat(l) { return Math.max.apply(null, l) === Math.min.apply(null, l); }
    need(!flat(xs), 'All x values are the same');
    for (i = 0; i < n; i++) { mx += xs[i] / n; my += ys[i] / n; }
    for (i = 0; i < n; i++) { var u = xs[i] - mx, w = ys[i] - my; sxx += u * u; syy += w * w; sxy += u * w; } // centred: no cancellation
    var b = sxy / sxx;
    return { a: my - b * mx, b: b, r: flat(ys) ? 1 : Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy))) };
  }

  // ---------- tolerance analysis ----------
  // parts: [{ name, nominal, tol (%) }]. Worst case over all corners; Monte Carlo with normal parts (tol = 3σ).
  function tolerance(src, parts, runs, seed) {
    need(parts.length > 0, 'Enter at least one part');
    var names = parts.map(function (p) { return p.name; }), f = compile(src, names);
    function env(vals) { var e = {}; names.forEach(function (k, i) { e[k] = vals[i]; }); return e; }
    var nominal = f(env(parts.map(function (p) { return p.nominal; })));
    need(isFinite(nominal), 'The expression has no value at the nominal values');
    var lo = Infinity, hi = -Infinity, corners = 1 << parts.length;
    for (var c = 0; c < corners; c++) {
      var y = f(env(parts.map(function (p, i) { return p.nominal * (1 + (c >> i & 1 ? 1 : -1) * p.tol / 100); })));
      if (y < lo) lo = y; if (y > hi) hi = y;
    }
    // deterministic PRNG so results do not jump on every keystroke
    var st = seed || 12345;
    function rnd() { // mulberry32: 32-bit integer steps, period 2^32
      st = (st + 0x6D2B79F5) | 0;
      var z = Math.imul(st ^ (st >>> 15), 1 | st);
      z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
      return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
    }
    function gauss() { var u = 1 - rnd(), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
    runs = runs || 10000;
    var sum = 0, sum2 = 0, mlo = Infinity, mhi = -Infinity;
    for (var r = 0; r < runs; r++) {
      var yv = f(env(parts.map(function (p) { return p.nominal * (1 + gauss() * p.tol / 300); })));
      sum += yv; sum2 += yv * yv; if (yv < mlo) mlo = yv; if (yv > mhi) mhi = yv;
    }
    var mean = sum / runs, sd = Math.sqrt(Math.max(0, sum2 / runs - mean * mean));
    return { nominal: nominal, min: lo, max: hi, minPct: (lo - nominal) / Math.abs(nominal) * 100, maxPct: (hi - nominal) / Math.abs(nominal) * 100,
      mean: mean, sd: sd, sdPct: sd / Math.abs(nominal) * 100, mcMin: mlo, mcMax: mhi };
  }

  // ---------- matrices ----------
  function size(A) { return [A.length, A[0].length]; }
  function mmul(A, B) {
    need(A[0].length === B.length, 'A columns must equal B rows');
    return A.map(function (row) { return B[0].map(function (_, j) { var s = 0; for (var k = 0; k < B.length; k++) s += row[k] * B[k][j]; return s; }); });
  }
  function madd(A, B, sign) {
    need(A.length === B.length && A[0].length === B[0].length, 'A and B must be the same size');
    return A.map(function (row, i) { return row.map(function (v, j) { return v + (sign || 1) * B[i][j]; }); });
  }
  function transpose(A) { return A[0].map(function (_, j) { return A.map(function (row) { return row[j]; }); }); }
  // LU with partial pivoting → { det, inverse?, solve(b) }
  function lu(A) {
    var n = A.length;
    need(A.every(function (r) { return r.length === n; }), 'The matrix must be square');
    // Scale rows and columns to about 1 first (by powers of 2, so nothing is rounded): with SI prefixes one matrix can
    // hold 1G and 1µ, and a small pivot there does not mean a singular matrix.
    function pow2(m) { return m > 0 && isFinite(m) ? Math.pow(2, Math.round(Math.log2(m))) : 1; }
    var M = A.map(function (r) { return r.slice(); }), P = [], det = 1;
    var rs = M.map(function (r) { return pow2(Math.max.apply(null, r.map(Math.abs))); });
    M.forEach(function (r, i) { for (var j = 0; j < n; j++) r[j] /= rs[i]; });
    var cs = M.map(function (_, j) { return pow2(Math.max.apply(null, M.map(function (r) { return Math.abs(r[j]); }))); });
    M.forEach(function (r) { for (var j = 0; j < n; j++) r[j] /= cs[j]; });
    for (var i = 0; i < n; i++) P[i] = i;
    var singular = false;
    for (var k = 0; k < n; k++) {
      var piv = k;
      for (var r = k + 1; r < n; r++) if (Math.abs(M[r][k]) > Math.abs(M[piv][k])) piv = r;
      if (Math.abs(M[piv][k]) <= 1e-13) { singular = true; det = 0; continue; }
      if (piv !== k) { var tmp = M[k]; M[k] = M[piv]; M[piv] = tmp; var tp = P[k]; P[k] = P[piv]; P[piv] = tp; det = -det; }
      det *= M[k][k];
      for (var r2 = k + 1; r2 < n; r2++) {
        var fct = M[r2][k] / M[k][k]; M[r2][k] = fct;
        for (var c = k + 1; c < n; c++) M[r2][c] -= fct * M[k][c];
      }
    }
    for (var q = 0; q < n; q++) det *= rs[q] * cs[q];
    function solveVec(b0) {
      need(!singular, 'The matrix is singular (det = 0): no unique solution');
      var b = b0.map(function (v, i) { return v / rs[i]; });
      var y = [], x = [];
      for (var i = 0; i < n; i++) { var s = b[P[i]]; for (var j = 0; j < i; j++) s -= M[i][j] * y[j]; y[i] = s; }
      for (var i2 = n - 1; i2 >= 0; i2--) { var s2 = y[i2]; for (var j2 = i2 + 1; j2 < n; j2++) s2 -= M[i2][j2] * x[j2]; x[i2] = s2 / M[i2][i2]; }
      return x.map(function (v, j) { return v / cs[j]; });
    }
    return { det: det, singular: singular, solve: solveVec };
  }
  function det(A) { return lu(A).det; }
  function inverse(A) {
    var L = lu(A), n = A.length, cols = [];
    for (var j = 0; j < n; j++) { var e = []; for (var i = 0; i < n; i++) e.push(i === j ? 1 : 0); cols.push(L.solve(e)); }
    return transpose(cols);
  }
  function solveLinear(A, b) { return lu(A).solve(b); }

  // ---------- plotting ----------
  // Sample f on [a, b] with n points; NaN/∞ break the line. Returns { xs, ys, ymin, ymax } (robust auto range).
  function sample(f, a, b, n) {
    var xs = [], ys = [], fin = [];
    for (var i = 0; i <= n; i++) {
      var x = a + (b - a) * i / n, y;
      try { y = f(x); } catch (e) { y = NaN; }
      xs.push(x); ys.push(isFinite(y) ? y : NaN);
      if (isFinite(y)) fin.push(y);
    }
    var lo = 0, hi = 1;
    if (fin.length) {
      var s = fin.slice().sort(function (p, q) { return p - q; });
      lo = s[Math.floor(s.length * 0.02)]; hi = s[Math.ceil(s.length * 0.98) - 1];
      // keep the true extremes when they are not far outliers
      if (s[0] >= lo - (hi - lo) * 0.5) lo = s[0];
      if (s[s.length - 1] <= hi + (hi - lo) * 0.5) hi = s[s.length - 1];
      if (hi === lo) { lo -= Math.abs(lo) * 0.1 || 1; hi += Math.abs(hi) * 0.1 || 1; }
    }
    return { xs: xs, ys: ys, ymin: lo, ymax: hi };
  }
  // "Nice" grid step for a range: 1, 2, 5 × 10ⁿ
  function niceStep(range, target) {
    var raw = range / (target || 6), p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }

  return {
    tokenize: tokenize, parse: parse, compile: compile, value: value, equation: equation, solve: solve,
    integrate: integrate, derivative: derivative, parseList: parseList, stats: stats, regression: regression,
    tolerance: tolerance, mmul: mmul, madd: madd, transpose: transpose, det: det, inverse: inverse, solveLinear: solveLinear,
    size: size, sample: sample, niceStep: niceStep, FUNCS: FUNCS, MathError: MathError
  };
});
