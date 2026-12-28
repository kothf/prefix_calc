// PrefixCalc symbolic calculus for the Math mode: simplify, differentiate and integrate f(x) given as a MATHX parse
// tree. Every antiderivative and derivative is checked numerically (F′ = f at sample points) before it is shown,
// so a wrong formula is never displayed: when no rule fits, integrate() returns null.
// Pure functions, no DOM. Depends on mathx.js (parser). Browser: window.SYM, Node: module.exports.
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./mathx.js'));
  else root.SYM = factory(root.MATHX);
})(this, function (MX) {
  'use strict';

  // ---------- tree helpers ----------
  function N(v) { return { num: v }; }
  var X = { v: 'x' }, E_CONST = { num: Math.E, c: 'e' };
  function B(op, a, b) { return { op: op, a: a, b: b }; }
  function F(fn, a) { return { fn: fn, a: a }; }
  function NEG(a) { return { op: 'neg', a: a }; }
  function mul() { var r = arguments[0]; for (var i = 1; i < arguments.length; i++) r = B('*', r, arguments[i]); return r; }
  function hasX(n) { return !!n && (n.v === 'x' || (n.a && hasX(n.a)) || (n.b && hasX(n.b))); }
  function pureNum(n) { return n.num != null && !n.c; }
  // a constant built only from plain numbers (no x, no π/e, no functions) → one number node
  function onlyNums(n) { return n.num != null ? !n.c : (!n.v && !n.fn && onlyNums(n.a) && (!n.b || onlyNums(n.b))); }
  function asNum(n) { return onlyNums(n) ? N(ev(n, 0)) : n; }

  var FN = MX.FUNCS;
  // a^b; thirds of a negative base take the real root, because ∛u is kept as u^(1/3) in canonical form
  function rpow(a, b) {
    var p = Math.round(b * 3);
    if (a < 0 && p % 3 !== 0 && Math.abs(b * 3 - p) < 1e-12) return (p % 2 ? -1 : 1) * Math.pow(-a, b);
    return Math.pow(a, b);
  }
  function ev(n, x) {
    if (n.num != null) return n.num;
    if (n.v) return x;
    if (n.fn) return FN[n.fn](ev(n.a, x));
    var a = ev(n.a, x);
    switch (n.op) {
      case 'neg': return -a;
      case '+': return a + ev(n.b, x);
      case '-': return a - ev(n.b, x);
      case '*': return a * ev(n.b, x);
      case '/': return a / ev(n.b, x);
      case '^': return rpow(a, ev(n.b, x));
      case '||': { var b = ev(n.b, x); return a === 0 || b === 0 ? 0 : a * b / (a + b); }
    }
    return NaN;
  }
  function subst(n, by) {
    if (n.v === 'x') return by;
    if (n.num != null) return n;
    if (n.fn) return F(n.fn, subst(n.a, by));
    return n.b ? B(n.op, subst(n.a, by), subst(n.b, by)) : { op: n.op, a: subst(n.a, by) };
  }

  // nearest simple fraction p/q (q ≤ 1000) or null
  function rat(v) {
    if (!isFinite(v)) return null;
    if (Number.isInteger(v)) return [v, 1];
    var s = v < 0 ? -1 : 1, x = Math.abs(v), h0 = 1, h1 = 0, k0 = 0, k1 = 1, y = x;
    for (var i = 0; i < 20; i++) {
      var a = Math.floor(y), h = a * h0 + h1, k = a * k0 + k1;
      if (k > 1000) break;
      h1 = h0; h0 = h; k1 = k0; k0 = k;
      if (Math.abs(x - h / k) <= 1e-10 * Math.max(1, x)) return [s * h, k];
      if (y - a < 1e-12) break;
      y = 1 / (y - a);
    }
    return null;
  }

  // ---------- printing ----------
  var SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  function numStr(v) {
    if (Object.is(v, -0)) v = 0;
    var r = rat(v);
    if (r) return r[1] === 1 ? String(r[0]).replace('-', '−') : (r[0] < 0 ? '−' : '') + Math.abs(r[0]) + '/' + r[1];
    return String(Number(v.toPrecision(6))).replace('-', '−').replace(/e\+?(−?\d+)$/, '×10^$1');
  }
  function prec(n) {
    if (n.num != null) { if (n.c) return 5; if (n.num < 0) return 3; var r = rat(n.num); return r && r[1] !== 1 ? 2 : 5; }
    if (n.v || n.fn) return 5;
    if (n.op === '^') return n.b.num === 0.5 || n.b.num === 1 / 3 ? 5 : 4;
    if (n.op === 'neg') return 3;
    if (n.op === '*' || n.op === '/') return 2;
    return 1;
  }
  function wrap(n, min) { var s = str(n); return prec(n) < min ? '(' + s + ')' : s; }
  function startsAlpha(s) { return /^[A-Za-zπ√∛(|e]/.test(s); }
  function str(n) {
    if (n.num != null) return n.c ? n.c : numStr(n.num);
    if (n.v) return n.v;
    if (n.fn) {
      if (n.fn === 'abs') return '|' + str(n.a) + '|';
      if (n.fn === 'exp') return n.a.v === 'x' ? 'eˣ' : 'e^' + wrap(n.a, 5);
      if (n.fn === 'ln' && n.a.fn === 'abs') return 'ln|' + str(n.a.a) + '|';
      return n.fn + '(' + str(n.a) + ')';
    }
    switch (n.op) {
      case 'neg': return '−' + wrap(n.a, 2);
      case '+': return str(n.a) + ' + ' + wrap(n.b, 2);
      case '-': return str(n.a) + ' − ' + wrap(n.b, 2);
      case '*': {
        var l = wrap(n.a, 2), r = wrap(n.b, 3);
        if (prec(n.b) === 2) r = '(' + str(n.b) + ')';
        var lnum = (n.a.num != null) || (n.a.op === '^' && n.a.a.num != null && !hasX(n.a));
        return l + (lnum && startsAlpha(r) ? '' : '·') + r;
      }
      case '/': return wrap(n.a, 2) + '/' + wrap(n.b, 4);
      case '^': {
        var e = n.b, base = wrap(n.a, 5);
        if (e.num === 0.5) return '√' + (prec(n.a) >= 5 && !n.a.fn ? base : '(' + str(n.a) + ')');
        if (e.num === 1 / 3) return '∛' + (prec(n.a) >= 5 && !n.a.fn ? base : '(' + str(n.a) + ')');
        if (pureNum(e) && Number.isInteger(e.num) && e.num >= 0) return base + String(e.num).split('').map(function (d) { return SUP[d]; }).join('');
        return base + '^' + wrap(e, 5);
      }
      case '||': return wrap(n.a, 2) + ' ∥ ' + wrap(n.b, 2);
    }
    return '?';
  }

  // ---------- canonical form: a sum of terms c·∏ bᵉ ----------
  function key(n) { return str(n); }
  function eTree(e) { return typeof e === 'number' ? N(e) : e; }
  function eAdd(a, b) { return typeof a === 'number' && typeof b === 'number' ? a + b : simp(B('+', eTree(a), eTree(b))); }
  function eMul(a, k) { return typeof a === 'number' ? a * k : simp(B('*', N(k), a)); }
  function isZeroE(e) { return typeof e === 'number' ? Math.abs(e) < 1e-14 : (pureNum(e) && e.num === 0); }
  function normF(fs) {
    var m = {}, order = [];
    fs.forEach(function (f) {
      var k = key(f.b);
      if (m[k]) m[k].e = eAdd(m[k].e, f.e); else { m[k] = { b: f.b, e: f.e }; order.push(k); }
    });
    return order.map(function (k) { var f = m[k]; if (f.e && typeof f.e === 'object' && pureNum(f.e)) f.e = f.e.num; return f; })
      .filter(function (f) { return !isZeroE(f.e); });
  }
  function tKey(t) { return t.f.map(function (f) { return key(f.b) + '^' + (typeof f.e === 'number' ? f.e : key(f.e)); }).sort().join('*'); }
  function merge(ts) {
    var m = {}, order = [];
    ts.forEach(function (t) {
      var k = tKey(t);
      if (m[k]) m[k].c += t.c; else { m[k] = { c: t.c, f: t.f }; order.push(k); }
    });
    var big = 0; order.forEach(function (k) { big = Math.max(big, Math.abs(m[k].c)); });
    return order.map(function (k) { return m[k]; }).filter(function (t) { return t.c !== 0 && Math.abs(t.c) > 1e-13 * big; });
  }
  function one() { return [{ c: 1, f: [] }]; }
  function atom(n) { return [{ c: 1, f: [{ b: n, e: 1 }] }]; }
  function mulT(A, B2) {
    if (A.length > 1 && B2.length === 1 && B2[0].f.some(function (f) { return key(f.b) === key(build(A)); })) A = atom(build(A));
    if (B2.length > 1 && A.length === 1 && A[0].f.some(function (f) { return key(f.b) === key(build(B2)); })) B2 = atom(build(B2));
    if (A.length > 1 && B2.length > 1 && A.length * B2.length > 12) { A = atom(build(A)); B2 = atom(build(B2)); }
    var out = [];
    A.forEach(function (a) { B2.forEach(function (b) { out.push({ c: a.c * b.c, f: normF(a.f.concat(b.f)) }); }); });
    return merge(out);
  }
  // (bᵉ)ᵏ: an even power loses the sign of b, so √(x²) is |x|, not x (exponents may be thirds, see rpow)
  function evenE(e) { var p = Math.round(e * 3); return Math.abs(e * 3 - p) < 1e-12 && p % 2 === 0; }
  function powF(f, k) {
    var e = eMul(f.e, k);
    if (typeof f.e === 'number' && typeof e === 'number' && hasX(f.b) && f.b.fn !== 'abs' && f.b.fn !== 'exp' && f.b.fn !== 'cosh' && evenE(f.e) && !evenE(e)) return { b: F('abs', f.b), e: e };
    return { b: f.b, e: e };
  }
  function powT(A, e) {
    e = asNum(e);
    if (pureNum(e)) {
      var k = e.num;
      if (k === 0) return one();
      if (k === 1) return A;
      if (A.length === 1) {
        var t = A[0];
        if (t.c === 0) return [];
        if (t.c > 0 || Number.isInteger(k)) {
          var cv = Math.pow(t.c, k), cf = [];
          if (!rat(cv) && t.c > 0 && t.c !== 1) { cv = 1; cf = [{ b: N(t.c), e: k }]; }
          return [{ c: cv, f: normF(cf.concat(t.f.map(function (f) { return powF(f, k); }))) }];
        }
      }
      return [{ c: 1, f: [{ b: build(A), e: k }] }];
    }
    // tree exponent
    if (A.length === 1 && A[0].c === 1 && A[0].f.length === 1 && A[0].f[0].b.c === 'e' && A[0].f[0].e === 1) return atom(F('exp', e));
    if (A.length === 1 && A[0].f.length === 0 && A[0].c > 0) return [{ c: 1, f: [{ b: N(A[0].c), e: e }] }];
    if (A.length === 1 && A[0].c === 1 && A[0].f.length === 1 && A[0].f[0].e === 1) return [{ c: 1, f: [{ b: A[0].f[0].b, e: e }] }];
    return [{ c: 1, f: [{ b: build(A), e: e }] }];
  }
  function nearInt(v) { return Math.abs(v - Math.round(v)) < 1e-12; }
  function lin(n) {
    if (n.num != null) return n.c ? atom(n) : (n.num === 0 ? [] : [{ c: n.num, f: [] }]);
    if (n.v) return atom(n);
    if (n.fn) {
      var a = simp(n.a);
      if (n.fn === 'sqrt') return powT(lin(a), N(0.5));
      if (n.fn === 'cbrt') return powT(lin(a), N(1 / 3));
      if (n.fn === 'exp' && a.fn === 'ln') return lin(a.a);
      if (n.fn === 'ln' && a.fn === 'exp') return lin(a.a);
      if (n.fn === 'ln' && a.c === 'e') return one();
      if (!hasX(a)) {
        var v = FN[n.fn](ev(a, 0));
        if (isFinite(v) && (nearInt(v) || (pureNum(a) && (n.fn === 'abs' || n.fn === 'sign' || n.fn === 'floor' || n.fn === 'ceil' || n.fn === 'round')))) return lin(N(nearInt(v) ? Math.round(v) : v));
      }
      if (n.fn === 'exp' && !hasX(a)) return powT(atom(E_CONST), a);
      return atom(F(n.fn, a));
    }
    switch (n.op) {
      case 'neg': return lin(n.a).map(function (t) { return { c: -t.c, f: t.f }; });
      case '+': return merge(lin(n.a).concat(lin(n.b)));
      case '-': return merge(lin(n.a).concat(lin(n.b).map(function (t) { return { c: -t.c, f: t.f }; })));
      case '*': return mulT(lin(n.a), lin(n.b));
      case '/': {
        var d = lin(n.b);
        if (!d.length) return [{ c: NaN, f: [] }];
        return mulT(lin(n.a), powT(d, N(-1)));
      }
      case '^': return powT(lin(n.a), asNum(simp(n.b)));
      case '||': return lin(B('/', B('*', n.a, n.b), B('+', n.a, n.b)));
    }
    return atom(n);
  }
  function expandPow(A, n) {
    var P = one();
    for (var i = 0; i < n; i++) {
      var out = [];
      P.forEach(function (a) { A.forEach(function (b) { out.push({ c: a.c * b.c, f: normF(a.f.concat(b.f)) }); }); });
      P = merge(out);
    }
    return P;
  }
  function deg(t) { var d = 0; t.f.forEach(function (f) { if (f.b.v === 'x' && typeof f.e === 'number') d += f.e; }); return d; }
  function fRank(f) { var b = f.b; return b.num != null ? 0 : b.v ? 1 : b.fn ? 2 : 3; }
  function fTree(b, e) { return e === 1 ? b : B('^', b, eTree(e)); }
  function termTree(t) {
    var c = Math.abs(t.c), r = rat(c), nc = r ? r[0] : c, dc = r ? r[1] : 1;
    var fs = t.f.slice().sort(function (p, q) { return fRank(p) - fRank(q); });
    var up = [], dn = [];
    fs.forEach(function (f) { if (typeof f.e === 'number' && f.e < 0) dn.push(fTree(f.b, -f.e)); else up.push(fTree(f.b, f.e)); });
    if (nc !== 1 || !up.length) up.unshift(N(nc));
    if (dc !== 1) dn.unshift(N(dc));
    var top = up.reduce(function (p, q) { return B('*', p, q); });
    return dn.length ? B('/', top, dn.reduce(function (p, q) { return B('*', p, q); })) : top;
  }
  function build(ts) {
    if (!ts.length) return N(0);
    if (ts.some(function (t) { return !isFinite(t.c); })) return N(NaN);
    var s = ts.slice().sort(function (p, q) {
      var dp = deg(p), dq = deg(q);
      if (dp !== dq) return dq - dp;
      return (p.f.length ? 0 : 1) - (q.f.length ? 0 : 1);
    });
    // lead with a positive term when there is one: 1 − x² rather than −x² + 1
    if (s[0].c < 0) { var pi = s.findIndex(function (t) { return t.c > 0; }); if (pi > 0) s.unshift(s.splice(pi, 1)[0]); }
    var out = null;
    s.forEach(function (t) {
      var tt = termTree(t);
      if (!out) out = t.c < 0 ? NEG(tt) : tt;
      else out = B(t.c < 0 ? '-' : '+', out, tt);
    });
    return out;
  }
  function simp(n) { return build(lin(n)); }

  // ---------- derivative ----------
  function d(n) {
    if (n.num != null) return N(0);
    if (n.v) return N(n.v === 'x' ? 1 : 0);
    if (!hasX(n)) return N(0);
    if (n.fn) {
      var u = n.a, du = d(u), g;
      switch (n.fn) {
        case 'sin': g = F('cos', u); break;
        case 'cos': g = NEG(F('sin', u)); break;
        case 'tan': g = B('^', F('cos', u), N(-2)); break;
        case 'asin': g = B('^', B('-', N(1), B('^', u, N(2))), N(-0.5)); break;
        case 'acos': g = NEG(B('^', B('-', N(1), B('^', u, N(2))), N(-0.5))); break;
        case 'atan': g = B('/', N(1), B('+', N(1), B('^', u, N(2)))); break;
        case 'sinh': g = F('cosh', u); break;
        case 'cosh': g = F('sinh', u); break;
        case 'tanh': g = B('^', F('cosh', u), N(-2)); break;
        case 'exp': g = F('exp', u); break;
        case 'ln': g = B('/', N(1), u); break;
        case 'log': g = B('/', N(1), B('*', u, F('ln', N(10)))); break;
        case 'log2': g = B('/', N(1), B('*', u, F('ln', N(2)))); break;
        case 'sqrt': g = B('/', N(1), B('*', N(2), F('sqrt', u))); break;
        case 'cbrt': g = B('/', N(1), B('*', N(3), B('^', u, N(2 / 3)))); break;
        case 'abs': g = B('/', F('abs', u), u); break;
        default: g = N(0);
      }
      return B('*', g, du);
    }
    switch (n.op) {
      case 'neg': return NEG(d(n.a));
      case '+': return B('+', d(n.a), d(n.b));
      case '-': return B('-', d(n.a), d(n.b));
      case '*': return B('+', B('*', d(n.a), n.b), B('*', n.a, d(n.b)));
      case '/': return B('-', B('/', d(n.a), n.b), B('/', B('*', n.a, d(n.b)), B('^', n.b, N(2))));
      case '||': return d(B('/', B('*', n.a, n.b), B('+', n.a, n.b)));
      case '^': {
        var a = n.a, b = n.b;
        if (!hasX(b)) return mul(b, B('^', a, B('-', b, N(1))), d(a));
        if (!hasX(a)) return mul(n, F('ln', a), d(b));
        return B('*', n, B('+', B('*', d(b), F('ln', a)), B('/', B('*', b, d(a)), a)));
      }
    }
    return N(NaN);
  }

  // ---------- numeric checks ----------
  var PTS = [0.31, 0.77, 1.29, 1.93, 2.61, 3.7, -0.43, -1.37, -2.2, 0.05, 5.3];
  function close(a, b) { return Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(a), Math.abs(b)); }
  function constRatio(num, den) {
    var r = null, n = 0;
    for (var i = 0; i < PTS.length; i++) {
      var a = ev(num, PTS[i]), b = ev(den, PTS[i]);
      if (!isFinite(a) || !isFinite(b) || b === 0) continue;
      var q = a / b;
      if (r === null) r = q; else if (Math.abs(q - r) > 1e-9 * Math.max(1, Math.abs(r))) return null;
      n++;
    }
    return n >= 3 && r !== 0 ? r : null;
  }
  // F′ = f at the sample points (central difference), at least 3 usable points
  function checkAnti(Ft, f) {
    var ok = 0;
    for (var i = 0; i < PTS.length; i++) {
      var x = PTS[i], h = 1e-5 * Math.max(1, Math.abs(x)), fx = ev(f, x), a = ev(Ft, x + h), b = ev(Ft, x - h);
      if (!isFinite(fx) || !isFinite(a) || !isFinite(b) || Math.abs(fx) > 1e8) continue;
      var dn = (a - b) / (2 * h);
      if (Math.abs(dn - fx) > 1e-4 * Math.max(1, Math.abs(fx))) return false;
      ok++;
    }
    return ok >= 3;
  }
  function checkSame(p, q) {
    var ok = 0;
    for (var i = 0; i < PTS.length; i++) {
      var a = ev(p, PTS[i]), b = ev(q, PTS[i]);
      if (!isFinite(a) || !isFinite(b)) continue;
      if (!close(a, b)) return false;
      ok++;
    }
    return ok >= 3;
  }

  // ---------- integration ----------
  // polynomial coefficients [c0, c1, c2, …] of n in x, or null
  function poly(n) {
    var ts = lin(n), cs = [];
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i], k = 0;
      for (var j = 0; j < t.f.length; j++) {
        var f = t.f[j];
        if (f.b.v === 'x' && typeof f.e === 'number' && Number.isInteger(f.e) && f.e > 0) k += f.e; else return null;
      }
      cs[k] = (cs[k] || 0) + t.c;
    }
    for (var q = 0; q < cs.length; q++) cs[q] = cs[q] || 0;
    return cs;
  }
  function linCoef(n) { var p = poly(n); return p && p.length === 2 && p[1] !== 0 ? p : null; }
  function lnAbs(u) { return F('ln', F('abs', u)); }
  // ∫ outer(u) du for a function of u
  function table(fn, u) {
    switch (fn) {
      case 'sin': return NEG(F('cos', u));
      case 'cos': return F('sin', u);
      case 'tan': return NEG(lnAbs(F('cos', u)));
      case 'exp': return F('exp', u);
      case 'sinh': return F('cosh', u);
      case 'cosh': return F('sinh', u);
      case 'tanh': return F('ln', F('cosh', u));
      case 'ln': return B('-', B('*', u, F('ln', u)), u);
      case 'log': return B('/', B('-', B('*', u, F('ln', u)), u), F('ln', N(10)));
      case 'log2': return B('/', B('-', B('*', u, F('ln', u)), u), F('ln', N(2)));
      case 'asin': return B('+', B('*', u, F('asin', u)), F('sqrt', B('-', N(1), B('^', u, N(2)))));
      case 'acos': return B('-', B('*', u, F('acos', u)), F('sqrt', B('-', N(1), B('^', u, N(2)))));
      case 'atan': return B('-', B('*', u, F('atan', u)), B('/', F('ln', B('+', N(1), B('^', u, N(2)))), N(2)));
      case 'abs': return B('/', B('*', u, F('abs', u)), N(2));
    }
    return null;
  }
  function powRule(u, k) { return k === -1 ? lnAbs(u) : B('/', B('^', u, N(k + 1)), N(k + 1)); }
  // ∫ dx / (p x² + q x + r)
  function quadInv(p, q, r) {
    var D = q * q - 4 * p * r, L = B('+', B('*', N(2 * p), X), N(q));
    if (Math.abs(D) < 1e-12) return B('/', N(-2), L);
    if (D < 0) { var s = Math.sqrt(-D), sr = sqrtTree(-D); return B('*', B('/', N(2), sr), F('atan', B('/', L, sr))); }
    var t = Math.sqrt(D), r1 = (-q + t) / (2 * p), r2 = (-q - t) / (2 * p);
    if (rat(r1) && rat(r2)) return B('*', N(1 / (p * (r1 - r2))), B('-', lnAbs(B('-', X, N(r1))), lnAbs(B('-', X, N(r2)))));
    var tr = sqrtTree(D);
    return B('*', B('/', N(1), tr), lnAbs(B('/', B('-', L, tr), B('+', L, tr))));
    function sqrtTree(v) { var w = Math.sqrt(v); return rat(w) ? N(w) : B('^', N(v), N(0.5)); }
  }
  // ∫ dx / √(p x² + q x + r)
  function quadInvSqrt(p, q, r) {
    var Q = B('+', B('+', B('*', N(p), B('^', X, N(2))), B('*', N(q), X)), N(r)), D = q * q - 4 * p * r;
    if (p < 0 && D > 0) return B('*', N(1 / Math.sqrt(-p)), F('asin', B('/', B('-', B('*', N(-2 * p), X), N(q)), N(Math.sqrt(D)))));
    if (p > 0) return B('*', N(1 / Math.sqrt(p)), lnAbs(B('+', B('+', B('*', N(2 * Math.sqrt(p)), F('sqrt', Q)), B('*', N(2 * p), X)), N(q))));
    return null;
  }
  function product(fs) { return fs.length ? build([{ c: 1, f: fs }]) : N(1); }

  function intFactors(fs, depth) {
    if (depth > 6) return null;
    var r;
    if (fs.length === 1) {
      var b = fs[0].b, e = fs[0].e;
      if (b.v === 'x') return typeof e === 'number' ? powRule(X, e) : (hasX(e) ? null : B('/', B('^', X, B('+', e, N(1))), B('+', e, N(1))));
      if (typeof e === 'number') {
        var lc = linCoef(b);
        if (lc) return B('/', powRule(b, e), N(lc[1]));
        var pq = poly(b);
        if (pq && pq.length === 3 && pq[2] !== 0) {
          if (e === -1) return quadInv(pq[2], pq[1], pq[0]);
          if (e === -0.5 && (r = quadInvSqrt(pq[2], pq[1], pq[0]))) return r;
          if (e === 0.5 && pq[2] < 0) {
            var kq = -pq[2], sx = B('+', X, N(pq[1] / (2 * pq[2]))), Aq = (pq[0] - pq[1] * pq[1] / (4 * pq[2])) / kq;
            if (Aq > 0) return B('+', B('/', B('*', sx, B('^', b, N(0.5))), N(2)), B('*', N(Math.sqrt(kq) * Aq / 2), F('asin', B('/', sx, N(Math.sqrt(Aq))))));
          }
        }
        if (b.fn) {
          var lu = linCoef(b.a);
          if (lu) {
            var a1 = N(lu[1]), u = b.a;
            if (e === 1 && (r = table(b.fn, u))) return B('/', r, a1);
            if (e === 2 && b.fn === 'sin') return B('-', B('/', X, N(2)), B('/', F('sin', B('*', N(2), u)), B('*', N(4), a1)));
            if (e === 2 && b.fn === 'cos') return B('+', B('/', X, N(2)), B('/', F('sin', B('*', N(2), u)), B('*', N(4), a1)));
            if (e === 2 && b.fn === 'tan') return B('-', B('/', F('tan', u), a1), X);
            if (e === -2 && b.fn === 'cos') return B('/', F('tan', u), a1);
            if (e === -2 && b.fn === 'sin') return NEG(B('/', B('/', F('cos', u), F('sin', u)), a1));
            if (e === -2 && b.fn === 'cosh') return B('/', F('tanh', u), a1);
            if ((b.fn === 'sin' || b.fn === 'cos') && Number.isInteger(e) && e >= 3 && e % 2 === 1 && e <= 15) {
              // sin²ᵐ⁺¹ = sin·(1 − cos²)ᵐ, substitute w = cos u (and the mirror for cos)
              var m = (e - 1) / 2, other = F(b.fn === 'sin' ? 'cos' : 'sin', u), sum = null, cb = 1;
              for (var kk = 0; kk <= m; kk++) {
                var tm = B('/', B('*', N(cb * (kk % 2 ? -1 : 1)), B('^', other, N(2 * kk + 1))), N(2 * kk + 1));
                sum = sum ? B('+', sum, tm) : tm; cb = cb * (m - kk) / (kk + 1);
              }
              return B('/', b.fn === 'sin' ? NEG(sum) : sum, a1);
            }
          }
        }
      } else if (!hasX(b) && b.num > 0) {
        var le = linCoef(e);
        if (le) return B('/', B('^', b, e), B('*', F('ln', b), N(le[1])));
      }
    }
    // substitution: find w with f = k · g(w) · w′
    for (var i = 0; i < fs.length; i++) {
      var fb = fs[i].b, fe = fs[i].e, rest = fs.slice(0, i).concat(fs.slice(i + 1));
      var cands = [];
      if (typeof fe === 'number' && hasX(fb) && fb.v !== 'x') cands.push({ w: fb, G: powRule(fb, fe), rest: rest });
      if (fb.fn && fe === 1 && hasX(fb.a) && table(fb.fn, fb.a)) cands.push({ w: fb.a, G: table(fb.fn, fb.a), rest: rest });
      if (!hasX(fb) && fb.num > 0 && typeof fe === 'object') cands.push({ w: fe, G: B('/', B('^', fb, fe), F('ln', fb)), rest: rest });
      for (var j = 0; j < cands.length; j++) {
        var cd = cands[j], k = constRatio(product(cd.rest), simp(d(cd.w)));
        if (k !== null) return B('*', N(k), cd.G);
      }
    }
    // ∫ x / (quadratic) and ∫ x·(linear)ᵏ, xⁿ·(linear)ᵏ: rewrite in u = a x + b
    var xs = fs.filter(function (f) { return f.b.v === 'x'; }), ot = fs.filter(function (f) { return f.b.v !== 'x'; });
    if (xs.length === 1 && ot.length === 1 && typeof xs[0].e === 'number' && Number.isInteger(xs[0].e) && xs[0].e > 0 && typeof ot[0].e === 'number') {
      var nx = xs[0].e, ob = ot[0].b, oe = ot[0].e, lb = linCoef(ob);
      if (lb && nx <= 6) {
        // x = (u − b)/a, dx = du/a
        var inner = build(mulT(expandPow(lin(B('/', B('-', X, N(lb[0])), N(lb[1]))), nx), lin(B('/', B('^', X, N(oe)), N(lb[1])))));
        var H = integrate0(inner, depth + 1);
        if (H) return subst(H, ob);
      }
      var qb = poly(ob);
      if (qb && qb.length === 3 && qb[2] !== 0 && nx === 1 && oe === -1) {
        var p2 = qb[2], q1 = qb[1], r0 = qb[0];
        return B('-', B('/', lnAbs(ob), N(2 * p2)), B('*', N(q1 / (2 * p2)), quadInv(p2, q1, r0)));
      }
    }
    // e^(a x + c) · sin/cos(b x + d): integrate by parts twice
    if (fs.length === 2 && fs.every(function (f) { return f.e === 1 && f.b.fn; })) {
      var ex = fs.filter(function (f) { return f.b.fn === 'exp'; })[0], tr = fs.filter(function (f) { return f.b.fn === 'sin' || f.b.fn === 'cos'; })[0];
      var la = ex && linCoef(ex.b.a), lt = tr && linCoef(tr.b.a);
      if (la && lt) {
        var aa = la[1], bb = lt[1], den = aa * aa + bb * bb, sn = F('sin', tr.b.a), cs = F('cos', tr.b.a);
        var inner2 = tr.b.fn === 'sin' ? B('-', B('*', N(aa), sn), B('*', N(bb), cs)) : B('+', B('*', N(aa), cs), B('*', N(bb), sn));
        return B('/', B('*', ex.b, inner2), N(den));
      }
    }
    // by parts: xⁿ · g(linear)
    if (xs.length === 1 && ot.length === 1 && typeof xs[0].e === 'number' && Number.isInteger(xs[0].e) && xs[0].e > 0 && xs[0].e <= 8) {
      var n0 = xs[0].e, O = ot[0];
      var ob2 = O.b, isLog = ob2.fn && /^(ln|log|log2|atan|asin|acos)$/.test(ob2.fn) && O.e === 1;
      if (isLog) {
        var P1 = B('/', B('^', X, N(n0 + 1)), N(n0 + 1)), dO = d(fTree(O.b, O.e));
        var rem = integrate0(simp(B('*', P1, dO)), depth + 1);
        if (rem) return B('-', B('*', P1, fTree(O.b, O.e)), rem);
      } else {
        var G1 = intFactors([O], depth + 1);
        if (G1) {
          var rem2 = integrate0(simp(B('*', B('*', N(n0), B('^', X, N(n0 - 1))), G1)), depth + 1);
          if (rem2) return B('-', B('*', B('^', X, N(n0)), G1), rem2);
        }
      }
    }
    return null;
  }
  function integrate0(n, depth) {
    var ts = lin(n), parts = [];
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i], cf = t.f.filter(function (f) { return !hasX(f.b) && !(typeof f.e === 'object' && hasX(f.e)); });
      var xf = t.f.filter(function (f) { return cf.indexOf(f) < 0; });
      var K = build([{ c: t.c, f: cf }]);
      var r = xf.length ? intFactors(xf, depth || 0) : X;
      if (!r) return null;
      parts.push(B('*', K, r));
    }
    return parts.length ? simp(parts.reduce(function (p, q) { return B('+', p, q); })) : N(0);
  }

  // ---------- public ----------
  function toTree(src) { return typeof src === 'string' ? MX.parse(src, ['x']) : src; }
  function derivative(src, order) {
    var t = toTree(src), r = t;
    for (var i = 0; i < (order || 1); i++) r = simp(d(r));
    return r;
  }
  function integrate(src) {
    var t = toTree(src), Fr;
    try { Fr = integrate0(simp(t), 0); } catch (e) { return null; }
    if (!Fr) return null;
    // the + C absorbs constant terms
    Fr = build(lin(Fr).filter(function (q) { return q.f.some(function (f) { return hasX(f.b) || (typeof f.e === 'object' && hasX(f.e)); }); }));
    if (!checkAnti(Fr, t)) return null;
    return Fr;
  }
  return {
    simplify: function (src) { return simp(toTree(src)); }, derivative: derivative, integrate: integrate,
    toString: str, evaluate: ev, check: { anti: checkAnti, same: checkSame }, d: d
  };
});
