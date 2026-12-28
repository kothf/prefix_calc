// PrefixCalc complex numbers and impedance: expressions with j, polar entry (10∠45), SI prefixes, ∥,
// and series/parallel RLC at a frequency. Pure functions, no DOM. Depends on si.js. Browser: window.CPLX.
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./si.js'));
  else root.CPLX = factory(root.SI);
})(this, function (SI) {
  'use strict';
  var TWO_PI = 2 * Math.PI, DEG = Math.PI / 180;

  function CError(message, pos) { this.message = message; this.pos = pos; }
  CError.prototype = Object.create(Error.prototype);

  function C(re, im) { return { re: re, im: im || 0 }; }
  function add(a, b) { return C(a.re + b.re, a.im + b.im); }
  function sub(a, b) { return C(a.re - b.re, a.im - b.im); }
  function mul(a, b) { return C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re); }
  function div(a, b) {
    var d = b.re * b.re + b.im * b.im;
    if (d === 0) throw new CError('Div by 0');
    return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
  }
  function abs(a) { return Math.hypot(a.re, a.im); }
  function arg(a) { return Math.atan2(a.im, a.re); }
  function polar(r, th) { return C(r * Math.cos(th), r * Math.sin(th)); }
  function par(a, b) {
    if (abs(a) === 0 || abs(b) === 0) return C(0, 0);
    var s = add(a, b);
    if (abs(s) === 0) throw new CError('Div by 0 in ∥ (resonance)');
    return div(mul(a, b), s);
  }
  function pow(a, b) {
    if (a.re === 0 && a.im === 0) return b.re > 0 ? C(0, 0) : (function () { throw new CError('0 to a negative power'); })();
    if (b.im === 0 && b.re === Math.round(b.re) && Math.abs(b.re) <= 64) {
      var r = C(1, 0), base = b.re < 0 ? div(C(1, 0), a) : a;
      for (var i = 0; i < Math.abs(b.re); i++) r = mul(r, base);
      return r;
    }
    var lr = Math.log(abs(a)), th = arg(a);  // exp(b · ln a)
    var e = C(b.re * lr - b.im * th, b.re * th + b.im * lr);
    return polar(Math.exp(e.re), e.im);
  }
  function sqrt(a) { return polar(Math.sqrt(abs(a)), arg(a) / 2); }
  function clean(a) {  // tiny parts from rounding (1e-16 of the other part) are zero
    var m = abs(a);
    return C(Math.abs(a.re) < m * 1e-13 ? 0 : a.re, Math.abs(a.im) < m * 1e-13 ? 0 : a.im);
  }

  // Number with optional SI prefix or RKM code, as in SI mode: 4k7, 10n, 2.2 µ, 1e-3
  var NUM = /^(\d+[fpnuµμmkKMGTRr]\d+|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?: ?[fpnuµμmkKMGT](?![A-Za-ik-vx-z]))?)/;

  function tokenize(src) {
    var s = String(src).replace(/[×∙⋅·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/∥/g, '||').replace(/,/g, '.');
    var t = [], i = 0;
    while (i < s.length) {
      var c = s[i];
      if (c === ' ') { i++; continue; }
      if (c === '|') { if (s[i + 1] !== '|') throw new CError('Expected ||', i); t.push({ op: '||', pos: i }); i += 2; continue; }
      if ('+-*/^()∠√'.indexOf(c) >= 0) { t.push({ op: c, pos: i }); i++; continue; }
      if (c === 'j' || c === 'i') { t.push({ num: C(0, 1), pos: i }); i++; continue; }
      if (c === 'π') { t.push({ num: C(Math.PI), pos: i }); i++; continue; }
      if (c === 'ω' || c === 'w') { t.push({ omega: true, pos: i }); i++; continue; }
      var m = s.slice(i).match(NUM);
      if (m) {
        var v;
        try { v = SI.evaluate(m[0]); } catch (e) { throw new CError(e.message, i); }
        t.push({ num: C(v), pos: i }); i += m[0].length; continue;
      }
      throw new CError('Unknown symbol ' + c, i);
    }
    return t;
  }

  // Precedence as in SI mode: + −  <  × ÷ (and implicit ×)  <  ∥  <  ^ and ∠  <  unary − √  <  ( ) / numbers.
  // ω (or w) is 2πf from opts.f. 10∠45 is polar entry in degrees.
  function evaluate(src, opts) {
    opts = opts || {};
    var t = tokenize(src), p = 0;
    if (!t.length) throw new CError('Empty', 0);
    function at(op) { return t[p] && t[p].op === op; }
    function startsOperand() { var k = t[p]; return k && (k.num || k.omega || k.op === '(' || k.op === '√'); }
    function expr() {
      var v = term();
      while (at('+') || at('-')) { var o = t[p++].op, r = term(); v = o === '+' ? add(v, r) : sub(v, r); }
      return v;
    }
    function term() {
      var v = parallel();
      for (;;) {
        if (at('*') || at('/')) { var o = t[p++].op, r = parallel(); v = o === '*' ? mul(v, r) : div(v, r); }
        else if (startsOperand()) v = mul(v, parallel());
        else return v;
      }
    }
    function parallel() {
      var v = power();
      while (at('||')) { p++; v = par(v, power()); }
      return v;
    }
    function power() {
      var b = unary();
      if (at('^')) { p++; return pow(b, power()); }
      if (at('∠')) {
        p++; var a = unary();
        if (b.im !== 0 || a.im !== 0) throw new CError('Polar needs real magnitude and angle', t[p - 1] && t[p - 1].pos);
        return polar(b.re, a.re * DEG);
      }
      return b;
    }
    function unary() {
      if (at('-')) { p++; return mul(C(-1), unary()); }
      if (at('+')) { p++; return unary(); }
      if (at('√')) { p++; return sqrt(unary()); }
      var k = t[p];
      if (!k) throw new CError('Incomplete', String(src).length);
      if (k.num) { p++; return k.num; }
      if (k.omega) {
        p++;
        if (!(opts.f > 0)) throw new CError('Enter the frequency to use ω', k.pos);
        return C(TWO_PI * opts.f);
      }
      if (k.op === '(') {
        p++;
        var v = expr();
        if (at(')')) p++; else if (p < t.length) throw new CError('Expected )', t[p].pos);
        return v;
      }
      throw new CError('Unexpected ' + k.op, k.pos);
    }
    var v = expr();
    if (p < t.length) throw new CError(at(')') ? 'Extra )' : 'Unexpected ' + (t[p].op || 'number'), t[p].pos);
    if (!isFinite(v.re) || !isFinite(v.im)) throw new CError('Out of range', 0);
    return clean(v);
  }

  // ---------- formatting ----------
  function rect(z, sig) {
    sig = sig || 4;
    if (z.im === 0) return SI.format(z.re, sig);
    if (z.re === 0) return (z.im < 0 ? '−' : '') + 'j' + SI.format(Math.abs(z.im), sig);
    return SI.format(z.re, sig) + (z.im < 0 ? ' − j' : ' + j') + SI.format(Math.abs(z.im), sig);
  }
  function polarText(z, sig) {
    var d = arg(z) / DEG;
    return SI.format(abs(z), sig || 4) + '∠' + Number(d.toFixed(2)) + '°';
  }

  // ---------- RLC at a frequency ----------
  // Missing parts are null: series → left out (a missing C is a short), parallel → left out (open).
  function rlc(f, r, l, c, topo) {
    if (!(f > 0)) throw new CError('Enter a positive frequency');
    var w = TWO_PI * f, parts = [];
    if (r != null) { if (!(r >= 0)) throw new CError('R must not be negative'); parts.push(C(r)); }
    if (l != null) { if (!(l > 0)) throw new CError('L must be positive'); parts.push(C(0, w * l)); }
    if (c != null) { if (!(c > 0)) throw new CError('C must be positive'); parts.push(C(0, -1 / (w * c))); }
    if (!parts.length) throw new CError('Enter at least one of R, L, C');
    var z;
    if (topo === 'parallel') {
      var y = C(0);
      parts.forEach(function (q) { if (abs(q) === 0) throw new CError('A part of 0 Ω shorts the parallel circuit'); y = add(y, div(C(1), q)); });
      z = abs(y) === 0 ? C(Infinity) : div(C(1), y);
    } else {
      z = C(0); parts.forEach(function (q) { z = add(z, q); });
    }
    z = clean(z);
    var out = { z: z, mag: abs(z), phase: arg(z) / DEG, w: w };
    if (l != null && c != null) {
      out.f0 = 1 / (TWO_PI * Math.sqrt(l * c));
      if (r != null && r > 0) out.q = topo === 'parallel' ? r * Math.sqrt(c / l) : Math.sqrt(l / c) / r;
    }
    return out;
  }

  // Equivalent series R and L or C of an impedance at f
  function equivalent(z, f) {
    var w = TWO_PI * f, o = { r: z.re };
    if (z.im > 0) o.l = z.im / w; else if (z.im < 0) o.c = -1 / (w * z.im);
    return o;
  }

  return { C: C, add: add, sub: sub, mul: mul, div: div, par: par, pow: pow, sqrt: sqrt, abs: abs, arg: arg, polar: polar,
    evaluate: evaluate, rect: rect, polarText: polarText, rlc: rlc, equivalent: equivalent, CError: CError };
});
