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
    var s = String(src).replace(/[×∙⋅·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/∥/g, '||').replace(/²/g, '^2').replace(/³/g, '^3').replace(/√/g, 'sqrt ').replace(/,/g, '.');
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
        var pm = s.slice(j).match(/^ ?([fpnuµμmkKMGT])(?![A-Za-z0-9_πµμ])/);
        if (pm) { v *= Math.pow(10, PREFIX[pm[1]]); j += pm[0].length; }
        t.push({ num: v, pos: i }); i = j; continue;
      }
      if ((m = s.slice(i).match(/^[A-Za-zπµμ_][A-Za-z0-9_]*/))) { t.push({ id: m[0], pos: i }); i += m[0].length; continue; }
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
        if (FUNCS[k.id]) {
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
    steps = steps || 4000;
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
    if (fa === 0) add(xa);
    for (var k = 1; k <= steps && roots.length < 20; k++) {
      var xb = from + k * h, fb = f(xb);
      if (fb === 0) add(xb);
      else if (isFinite(fa) && isFinite(fb) && fa !== 0 && (fa < 0) !== (fb < 0)) add(refine(f, xa, xb, fa));
      xa = xb; fa = fb;
    }
    roots.sort(function (a, b) { return a - b; });
    return roots.map(function (x) { return Math.abs(x) < 1e-12 * Math.max(Math.abs(from), Math.abs(to)) ? 0 : x; });
  }

  // ---------- calculus ----------
  // Adaptive Simpson with Richardson correction.
  function integrate(src, a, b, tol) {
    var f = typeof src === 'function' ? src : compile(src);
    need(isFinite(a) && isFinite(b), 'Limits must be numbers');
    if (a === b) return 0;
    tol = tol || 1e-10;
    var calls = 0;
    function simpson(a, fa, b, fb) { var m = (a + b) / 2, fm = f(m); calls++; return { m: m, fm: fm, s: (b - a) / 6 * (fa + 4 * fm + fb) }; }
    function rec(a, fa, b, fb, whole, eps, depth) {
      var l = simpson(a, fa, whole.m, whole.fm), r = simpson(whole.m, whole.fm, b, fb), d = l.s + r.s - whole.s;
      if (depth <= 0 || calls > 200000 || Math.abs(d) <= 15 * eps) return l.s + r.s + d / 15;
      return rec(a, fa, whole.m, whole.fm, l, eps / 2, depth - 1) + rec(whole.m, whole.fm, b, fb, r, eps / 2, depth - 1);
    }
    var fa = f(a), fb = f(b);
    need(isFinite(fa) && isFinite(fb), 'The function is not defined at a limit');
    var w = simpson(a, fa, b, fb), scale = Math.max(1e-300, Math.abs(w.s));
    var v = rec(a, fa, b, fb, w, Math.max(tol * scale, 1e-300), 50);
    need(isFinite(v), 'The integral does not converge');
    return v;
  }
  // Central differences with Richardson extrapolation; order 1 or 2.
  function derivative(src, x, order) {
    var f = typeof src === 'function' ? src : compile(src);
    order = order || 1;
    var h = 1e-2 * Math.max(1, Math.abs(x)), T = [];
    function d(h) { return order === 1 ? (f(x + h) - f(x - h)) / (2 * h) : (f(x + h) - 2 * f(x) + f(x - h)) / (h * h); }
    for (var i = 0; i < 6; i++) {
      T[i] = [d(h)];
      for (var j = 1; j <= i; j++) { var p = Math.pow(4, j); T[i][j] = (p * T[i][j - 1] - T[i - 1][j - 1]) / (p - 1); }
      h /= 2;
    }
    var v = T[5][5];
    need(isFinite(v), 'Not differentiable here');
    return Math.abs(v) < 1e-12 * Math.max(1, Math.abs(f(x))) ? 0 : v;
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
    var n = xs.length, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (var i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; syy += ys[i] * ys[i]; sxy += xs[i] * ys[i]; }
    var dx = n * sxx - sx * sx, dy = n * syy - sy * sy;
    need(dx !== 0, 'All x values are the same');
    var b = (n * sxy - sx * sy) / dx, a = (sy - b * sx) / n;
    return { a: a, b: b, r: dy === 0 ? 1 : (n * sxy - sx * sy) / Math.sqrt(dx * dy) };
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
    function rnd() { st = (st * 1103515245 + 12345) % 2147483648; return st / 2147483648; }
    function gauss() { var u = 1 - rnd(), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
    runs = runs || 10000;
    var sum = 0, sum2 = 0, mlo = Infinity, mhi = -Infinity;
    for (var r = 0; r < runs; r++) {
      var yv = f(env(parts.map(function (p) { return p.nominal * (1 + gauss() * p.tol / 300); })));
      sum += yv; sum2 += yv * yv; if (yv < mlo) mlo = yv; if (yv > mhi) mhi = yv;
    }
    var mean = sum / runs, sd = Math.sqrt(Math.max(0, sum2 / runs - mean * mean));
    return { nominal: nominal, min: lo, max: hi, minPct: (lo / nominal - 1) * 100, maxPct: (hi / nominal - 1) * 100,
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
    var M = A.map(function (r) { return r.slice(); }), P = [], det = 1, scale = 0;
    A.forEach(function (r) { r.forEach(function (v) { scale = Math.max(scale, Math.abs(v)); }); });
    for (var i = 0; i < n; i++) P[i] = i;
    var singular = false;
    for (var k = 0; k < n; k++) {
      var piv = k;
      for (var r = k + 1; r < n; r++) if (Math.abs(M[r][k]) > Math.abs(M[piv][k])) piv = r;
      if (Math.abs(M[piv][k]) <= 1e-13 * Math.max(scale, 1e-300)) { singular = true; det = 0; continue; }
      if (piv !== k) { var tmp = M[k]; M[k] = M[piv]; M[piv] = tmp; var tp = P[k]; P[k] = P[piv]; P[piv] = tp; det = -det; }
      det *= M[k][k];
      for (var r2 = k + 1; r2 < n; r2++) {
        var fct = M[r2][k] / M[k][k]; M[r2][k] = fct;
        for (var c = k + 1; c < n; c++) M[r2][c] -= fct * M[k][c];
      }
    }
    function solveVec(b) {
      need(!singular, 'The matrix is singular (det = 0): no unique solution');
      var y = [], x = [];
      for (var i = 0; i < n; i++) { var s = b[P[i]]; for (var j = 0; j < i; j++) s -= M[i][j] * y[j]; y[i] = s; }
      for (var i2 = n - 1; i2 >= 0; i2--) { var s2 = y[i2]; for (var j2 = i2 + 1; j2 < n; j2++) s2 -= M[i2][j2] * x[j2]; x[i2] = s2 / M[i2][i2]; }
      return x;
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
